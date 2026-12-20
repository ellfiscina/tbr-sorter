'use client';

import { useCallback, useEffect, useState } from 'react';

import { Book } from '@/lib/types';

import BookItem from './book-item';

interface BookListProps {
  initialBooks: Book[];
  // False while the books are sorted for display: a drag would save that order.
  canDrag: boolean;
  // Saves the queue in the order shown, once a drag ends.
  onReorder: (books: Book[]) => void;
}

const BookList = ({ initialBooks, canDrag, onReorder }: BookListProps) => {
  const [books, setBooks] = useState(initialBooks);
  const [prevInitialBooks, setPrevInitialBooks] = useState(initialBooks);
  const [isDragging, setIsDragging] = useState(false);
  const [hasUnsavedMove, setHasUnsavedMove] = useState(false);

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
      onReorder(books);
    } else {
      setBooks(initialBooks);
    }

    setHasUnsavedMove(false);
    // Keep the order on screen rather than flashing back to the server's
    // older order; the refresh after this save brings the new one.
    setPrevInitialBooks(initialBooks);
  }, [isDragging, hasUnsavedMove, books, initialBooks, onReorder]);

  return (
    <div className="space-y-3" role="list" aria-label="Reading queue">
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
  );
};

export default BookList;
