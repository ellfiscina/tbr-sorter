'use server';

import { refresh } from 'next/cache';

import {
  createBook,
  deleteBook,
  fetchBook,
  mergeBookDetails,
  updateBook,
  updateBooksOrder,
} from './data';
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

  const fields = ['title', 'author', 'isbn', 'pages', 'published_date', 'language'];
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

  try {
    const current = await fetchBook(id);
    if (!current) return fail('Book not found');

    const isbnChanged = (current.isbn || null) !== isbn;

    await updateBook(
      id,
      {
        title,
        author,
        isbn,
        pages,
        publishedDate: text(formData, 'published_date'),
        language: text(formData, 'language'),
      },
      isbnChanged
    );

    // A new ISBN gets the new edition's cover and fills any fields left empty.
    // If the lookup fails, the next page load tries again.
    if (isbnChanged && isbn) {
      const details = await getBookDetails(isbn);
      if (details) await mergeBookDetails(id, details);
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
