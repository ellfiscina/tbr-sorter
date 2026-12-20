'use server';

import { refresh } from 'next/cache';

import { auth } from './auth';
import { isAllowedCoverUrl, isLookupCover } from './coverSources';
import { createBook, deleteBook, fetchBook, fetchIsbns, restoreBook, updateBook, updateBooksOrder } from './data';
import { AuthorCache, getBookDetails, IsbnLookup, lookupBookByIsbn } from './getBookDetails';
import { isValidIsbn, MAX_ISBN_BATCH, normalizeIsbn, splitIsbns } from './isbn';
import { mapWithLimit } from './mapWithLimit';
import { Book } from './types';

export interface EditBookState {
  success: boolean | null;
  error?: string;
  // What was typed, sent back on error: React clears the form after every
  // submit, and the form shows these again instead of losing the user's edits.
  values?: Record<string, string>;
}

const text = (formData: FormData, name: string) =>
  formData.get(name)?.toString().trim() || null;

export async function addBook(
  prevState: { success: boolean | null },
  formData: FormData
) {
  const title = formData.get('title')?.toString();
  const author = formData.get('author')?.toString();
  const isbn = formData.get('isbn')?.toString();
  const inSeries = formData.get('in_series') === 'on';

  if (!title || !author) {
    return { success: false };
  }

  // Check the login before calling Open Library on the caller's behalf.
  const session = await auth();
  if (!session?.user?.id) return { success: false };

  // A failed lookup leaves details_fetched_at empty, so it is retried on the
  // next page load.
  const details = isbn ? await getBookDetails(isbn) : null;

  try {
    await createBook(title, author, isbn, details, inSeries);
  } catch {
    return { success: false };
  }

  refresh();
  return { success: true };
}

// What went wrong with one ISBN. 'in-list' ones are done, so they don't go
// back in the box; the others do, to fix or try again.
export type IsbnIssue = 'invalid' | 'in-list' | 'not-found' | 'error' | 'over-limit';

export interface AddByIsbnState {
  added: string[] | null;
  issues: { isbn: string; issue: IsbnIssue }[];
  // The ISBNs to leave in the box after this submit.
  remaining: string;
  error?: string;
}

export async function addBooksByIsbn(
  prevState: AddByIsbnState,
  formData: FormData
): Promise<AddByIsbnState> {
  const typed = splitIsbns(formData.get('isbns')?.toString() ?? '');
  if (typed.length === 0) {
    return { added: null, issues: [], remaining: '', error: 'Enter at least one ISBN.' };
  }

  const session = await auth();
  if (!session?.user?.id) {
    return { added: null, issues: [], remaining: typed.join('\n'), error: 'Please sign in again.' };
  }

  let inList: Set<string>;
  try {
    inList = await fetchIsbns();
  } catch {
    return { added: null, issues: [], remaining: typed.join('\n'), error: 'Something went wrong. Try again.' };
  }

  const issues: AddByIsbnState['issues'] = [];
  const toLookUp: string[] = [];
  const seen = new Set<string>();

  for (const raw of typed) {
    const isbn = normalizeIsbn(raw);
    if (seen.has(isbn)) continue;
    seen.add(isbn);

    if (!isValidIsbn(isbn)) issues.push({ isbn: raw, issue: 'invalid' });
    else if (inList.has(isbn)) issues.push({ isbn, issue: 'in-list' });
    else if (toLookUp.length >= MAX_ISBN_BATCH) issues.push({ isbn, issue: 'over-limit' });
    else toLookUp.push(isbn);
  }

  const authorCache: AuthorCache = new Map();
  const lookups = await mapWithLimit(toLookUp, 5, (isbn) => lookupBookByIsbn(isbn, authorCache));

  // Added one by one, in the order typed, so they join the end of the list
  // in that order.
  const added: string[] = [];
  for (const [i, isbn] of toLookUp.entries()) {
    const lookup: IsbnLookup = lookups[i];
    if (lookup.status !== 'found') {
      issues.push({ isbn, issue: lookup.status });
      continue;
    }

    try {
      await createBook(lookup.title, lookup.author, isbn, lookup.details);
      added.push(lookup.title);
    } catch {
      issues.push({ isbn, issue: 'error' });
    }
  }

  if (added.length > 0) refresh();

  // Back in the box in the order typed.
  const order = (isbn: string) => typed.findIndex((raw) => raw === isbn || normalizeIsbn(raw) === isbn);
  issues.sort((a, b) => order(a.isbn) - order(b.isbn));

  return {
    added,
    issues,
    remaining: issues.filter((i) => i.issue !== 'in-list').map((i) => i.isbn).join('\n'),
  };
}

export async function editBook(
  prevState: EditBookState,
  formData: FormData
): Promise<EditBookState> {
  const id = text(formData, 'id');
  const title = text(formData, 'title');
  const author = text(formData, 'author');
  const isbn = text(formData, 'isbn');
  const pagesText = text(formData, 'pages');

  const coverInput = text(formData, 'cover');
  const inSeries = formData.get('in_series') === 'on';

  const fields = ['title', 'author', 'isbn', 'pages', 'published_year', 'language', 'cover', 'in_series'];
  const values = Object.fromEntries(
    fields.map((name) => [name, formData.get(name)?.toString() ?? ''])
  );
  const fail = (error: string) => ({ success: false, error, values });

  if (!id) return fail('Something went wrong');
  if (!title || !author) return fail('Title and author are required');

  const pages = pagesText ? Number(pagesText) : null;
  if (pages !== null && (!Number.isInteger(pages) || pages <= 0)) {
    return fail('Pages must be a whole number above 0');
  }

  const yearText = text(formData, 'published_year');
  const publishedYear = yearText ? Number(yearText) : null;
  const latestYear = new Date().getFullYear() + 5;
  if (publishedYear !== null && (!Number.isInteger(publishedYear) || publishedYear < 1000 || publishedYear > latestYear)) {
    return fail(`Published must be a year between 1000 and ${latestYear}`);
  }

  if (coverInput && !isAllowedCoverUrl(coverInput)) {
    return fail('Cover must be a Goodreads or Amazon image link (m.media-amazon.com)');
  }

  try {
    const current = await fetchBook(id);
    if (!current) return fail('Book not found');

    const isbnChanged = (current.isbn || null) !== isbn;
    const language = text(formData, 'language');

    if (!isbnChanged) {
      await updateBook(
        id,
        { title, author, isbn, pages, publishedYear, language, cover: coverInput, inSeries },
        undefined
      );
    } else {
      // The ISBN changed, so the old details belong to another edition. Look up
      // the new one first: anything edited in this save wins; fields left as
      // they were take the new edition's value where it has one.
      const details = isbn ? await getBookDetails(isbn) : null;
      const newer = <T,>(input: T | null, old: T | null | undefined, found?: T | null) =>
        input !== (old ?? null) ? input : (found ?? input);

      // A pasted cover is kept; a looked-up one is replaced. If the lookup
      // failed, the cover is left empty and the next page load fills it.
      const coverEdited = coverInput !== (current.cover || null);
      const coverWasLookedUp = !current.cover || isLookupCover(current.cover);
      const cover = coverEdited || !coverWasLookedUp ? coverInput : (details?.cover ?? null);

      await updateBook(
        id,
        {
          title,
          author,
          isbn,
          pages: newer(pages, current.pages, details?.pages),
          publishedYear: newer(publishedYear, current.published_year, details?.publishedYear),
          language: newer(language, current.language, details?.language),
          cover,
          inSeries,
        },
        details ? new Date() : null
      );
    }
  } catch {
    return fail('Something went wrong');
  }

  refresh();
  return { success: true };
}

// Returns the removed book, for Undo, or null if nothing was removed.
export async function removeBook(id: string): Promise<Book | null> {
  try {
    const removed = await deleteBook(id);
    refresh();
    return removed;
  } catch {
    return null;
  }
}

// Book ids are whole numbers (serial) in the app's database; UUIDs are
// accepted too, for databases set up that way.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isBookId = (id: unknown) =>
  (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) ||
  (typeof id === 'string' && (/^[1-9][0-9]{0,15}$/.test(id) || UUID.test(id)));
const textOrNull = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim() && value.length <= max ? value : null;
const intOrNull = (value: unknown, min: number, max: number) =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max
    ? (value as number)
    : null;

// Undo for removeBook. The book comes back from the browser, so every field
// is checked again: only this user's own book can be put back, and only
// with values the app could have saved.
export async function undoRemoveBook(book: Book): Promise<boolean> {
  const title = textOrNull(book?.title, 500);
  const author = textOrNull(book?.author, 500);
  const order = intOrNull(book?.order, 0, 1_000_000);
  if (!isBookId(book?.id) || !title || !author || order === null) {
    return false;
  }

  const cover = typeof book.cover === 'string' && isAllowedCoverUrl(book.cover) ? book.cover : null;
  const fetchedAt = book.details_fetched_at ? new Date(book.details_fetched_at) : null;

  try {
    const restored = await restoreBook({
      id: book.id,
      title,
      author,
      isbn: textOrNull(book.isbn, 40),
      order,
      pages: intOrNull(book.pages, 1, 99_999),
      publishedYear: intOrNull(book.published_year, 1000, 9999),
      language: textOrNull(book.language, 100),
      cover,
      inSeries: book.in_series === true,
      detailsFetchedAt: fetchedAt && !Number.isNaN(fetchedAt.getTime()) ? fetchedAt : null,
    });
    if (restored) refresh();
    return restored;
  } catch {
    return false;
  }
}

export async function reorderBooks(books: { id: string; order: number }[]) {
  await updateBooksOrder(books);
  refresh()
}
