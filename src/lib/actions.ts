'use server';

import { refresh } from 'next/cache';

import {
  createBook,
  deleteBook,
  fetchBook,
  updateBookDetails,
  updateBooksOrder,
} from './data';
import { getBookDetails } from './getBookDetails';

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

  // A failed lookup leaves details_fetched_at empty, so the details are
  // looked up again the first time the book is opened.
  const details = isbn ? await getBookDetails(isbn) : null;

  try {
    await createBook(title, author, isbn, details);
  } catch {
    return { success: false };
  }

  refresh();
  return { success: true };
}

// Looks up details for a book that has an ISBN but no completed lookup yet,
// e.g. books added before these columns existed.
export async function loadBookDetails(id: string) {
  const book = await fetchBook(id);
  if (!book?.isbn || book.details_fetched_at) return;

  const details = await getBookDetails(book.isbn);
  if (!details) return;

  await updateBookDetails(id, details);
  refresh();
}

export async function removeBook(id: string) {
  await deleteBook(id);
  refresh()
}

export async function reorderBooks(books: { id: string; order: number }[]) {
  await updateBooksOrder(books);
  refresh()
}
