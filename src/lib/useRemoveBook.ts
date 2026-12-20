'use client';

import { useCallback } from 'react';

import { useNotification } from '@/contexts/notification-context';

import { removeBook, undoRemoveBook } from './actions';
import { Book } from './types';

const UNDO_WINDOW = 6000;

// Removes a book and shows a toast with Undo, which puts it back where it was.
export function useRemoveBook() {
  const { showNotification, clearNotification } = useNotification();

  return useCallback(
    (book: Book, message: string) => {
      const removal = removeBook(book.id);

      const undo = async () => {
        clearNotification();
        const removed = await removal;
        const restored = removed ? await undoRemoveBook(removed) : false;
        if (!restored) showNotification("Couldn't undo. Add the book again.", 'error');
      };

      showNotification(message, 'success', UNDO_WINDOW, { label: 'Undo', onClick: undo });

      removal.then((removed) => {
        if (!removed) showNotification('Something went wrong. The book was not removed.', 'error');
      });
    },
    [showNotification, clearNotification]
  );
}
