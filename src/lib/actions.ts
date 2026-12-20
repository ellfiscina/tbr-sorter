'use server';

import { refresh } from 'next/cache';

import { auth } from './auth';
import { isAllowedCoverUrl, isLookupCover } from './coverSources';
import { createBook, deleteBook, fetchBook, updateBook, updateBooksOrder } from './data';
import { getBookDetails } from './getBookDetails';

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
    await createBook(title, author, isbn, details);
  } catch {
    return { success: false };
  }

  refresh();
  return { success: true };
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

  const fields = ['title', 'author', 'isbn', 'pages', 'published_year', 'language', 'cover'];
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
        { title, author, isbn, pages, publishedYear, language, cover: coverInput },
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

export async function removeBook(id: string) {
  await deleteBook(id);
  refresh()
}

export async function reorderBooks(books: { id: string; order: number }[]) {
  await updateBooksOrder(books);
  refresh()
}
