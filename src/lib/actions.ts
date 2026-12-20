'use server';

import { refresh } from 'next/cache';

import { createBook, deleteBook, updateBooksOrder } from './data';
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

export async function removeBook(id: string) {
  await deleteBook(id);
  refresh()
}

export async function reorderBooks(books: { id: string; order: number }[]) {
  await updateBooksOrder(books);
  refresh()
}
