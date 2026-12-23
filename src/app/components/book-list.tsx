'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { Book } from '@/lib/types';

import BookDragLayer from './book-drag-layer';
import BookItem from './book-item';

// Slides rows from their old position to their new one whenever the order
// changes (dragging past a book, or changing the sort), instead of jumping.
// FLIP: measure where each row was, let React move it, then animate the
// difference back to zero.
function useSlideOnReorder(order: string) {
  const listRef = useRef<HTMLDivElement>(null);
  const positions = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;

    const rows = list.querySelectorAll<HTMLElement>('[data-book-id]');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const next = new Map<string, number>();

    rows.forEach((row) => {
      // Measure without any slide still running.
      row.style.transition = 'none';
      row.style.transform = '';
      const top = row.getBoundingClientRect().top;
      next.set(row.dataset.bookId!, top);

      const before = positions.current.get(row.dataset.bookId!);
      if (before === undefined || reduceMotion || before === top) return;

      row.style.transform = `translateY(${before - top}px)`;
      // Force the browser to apply the start position before animating.
      void row.offsetHeight;
      row.style.transition = 'transform 200ms cubic-bezier(0.2, 0, 0, 1)';
      row.style.transform = '';
    });

    positions.current = next;
  }, [order]);

  return listRef;
}

interface BookListProps {
  initialBooks: Book[];
  // False while the books are sorted for display: a drag would save that order.
  canDrag: boolean;
  // Saves the queue in the order shown, once a drag ends. Resolves to whether
  // it was saved.
  onReorder: (books: Book[]) => Promise<boolean>;
}

const BookList = ({ initialBooks, canDrag, onReorder }: BookListProps) => {
  const [books, setBooks] = useState(initialBooks);
  const [prevInitialBooks, setPrevInitialBooks] = useState(initialBooks);
  const [isDragging, setIsDragging] = useState(false);
  const [hasUnsavedMove, setHasUnsavedMove] = useState(false);
  // Counts saves, so a failed save only undoes the move if no later one started.
  const saveCount = useRef(0);

  // Pick up fresh server data (after add/delete/reorder triggers refresh()).
  // Held while a drag is in progress or not yet saved: the refresh from the
  // previous drop can arrive mid-drag and would reset the list under the
  // user's pointer.
  if (!isDragging && !hasUnsavedMove && initialBooks !== prevInitialBooks) {
    setPrevInitialBooks(initialBooks);
    setBooks(initialBooks);
  }

  // While dragging, only the order on screen changes.
  const moveBook = useCallback((dragIndex: number, hoverIndex: number) => {
    setBooks(prevBooks => {
      const nextBooks = [...prevBooks];

      const [dragged] = nextBooks.splice(dragIndex, 1);
      nextBooks.splice(hoverIndex, 0, dragged);

      return nextBooks;
    });
    setHasUnsavedMove(true);
  }, []);

  const handleDragStart = useCallback(() => setIsDragging(true), []);
  const handleDragEnd = useCallback(() => setIsDragging(false), []);

  // Saved once, after the drop has been rendered. Saving on every step used
  // position numbers the page hadn't caught up with yet (two books could end up
  // with the same position), and reading the order inside the drop handler
  // could miss the last step of the drag.
  useEffect(() => {
    if (isDragging || !hasUnsavedMove) return;

    const moved = books.some((book, i) => book.id !== initialBooks[i]?.id);
    if (moved) {
      const save = ++saveCount.current;
      const savedOrder = initialBooks;
      // Not saved: go back to the order the server has, rather than showing
      // one that will be gone on the next load.
      onReorder(books).then((saved) => {
        if (!saved && save === saveCount.current) setBooks(savedOrder);
      });
    } else {
      setBooks(initialBooks);
    }

    setHasUnsavedMove(false);
    // Keep the order on screen rather than flashing back to the server's
    // older order; the refresh after this save brings the new one.
    setPrevInitialBooks(initialBooks);
  }, [isDragging, hasUnsavedMove, books, initialBooks, onReorder]);

  const listRef = useSlideOnReorder(books.map((book) => book.id).join(','));

  return (
    <>
    <BookDragLayer />
    <div ref={listRef} className="bg-white rounded-[1.25rem] shadow-sm" role="list" aria-label="Reading queue">
      {books.map((book, index) => (
        <BookItem
          key={book.id}
          book={book}
          index={index}
          totalBooks={books.length}
          moveBook={moveBook}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          canDrag={canDrag}
        />
      ))}
    </div>
    </>
  );
};

export default BookList;
