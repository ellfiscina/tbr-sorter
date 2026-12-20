'use client';

import { useCallback, useEffect, useState } from 'react';

import { reorderBooks } from '@/lib/actions';
import { Book } from '@/lib/types';

import BookItem from './book-item';

interface BookListProps {
  initialBooks: Book[];
  // False while the books are sorted for display: a drag would save that order.
  canDrag: boolean;
}

const BookList = ({ initialBooks, canDrag }: BookListProps) => {
  const [books, setBooks] = useState(initialBooks);
  const [prevInitialBooks, setPrevInitialBooks] = useState(initialBooks);

  // Pick up fresh server data (after add/delete/reorder triggers refresh()).
  if (initialBooks !== prevInitialBooks) {
    setPrevInitialBooks(initialBooks);
    setBooks(initialBooks);
  }

  const [pendingReorder, setPendingReorder] = useState<{
    dragIndex: number;
    hoverIndex: number;
  } | null>(null);

  useEffect(() => {
    if (!pendingReorder) return;

    const { dragIndex, hoverIndex } = pendingReorder;

    const start = Math.min(dragIndex, hoverIndex);
    const end = Math.max(dragIndex, hoverIndex);

    // Reuse the order values already held by this range, so the new
    // positions never collide with the up-next book or books outside it.
    const affected = books.slice(start, end + 1);
    const orders = affected.map(book => book.order).sort((a, b) => a - b);
    const updates = affected.map((book, i) => ({
      ...book,
      order: orders[i],
    }));

    reorderBooks(updates);

    setPendingReorder(null);
  }, [pendingReorder, books]);

  const moveBook = useCallback(
    (dragIndex: number, hoverIndex: number) => {
      setBooks(prevBooks => {
        const nextBooks = [...prevBooks];

        const [dragged] = nextBooks.splice(dragIndex, 1);
        nextBooks.splice(hoverIndex, 0, dragged);

        return nextBooks;
      });

      setPendingReorder({ dragIndex, hoverIndex });
    },[]);

  return (
    <div className="space-y-3" role="list" aria-label="Reading queue">
      {books.map((book, index) => (
        <BookItem
          key={book.id}
          book={book}
          index={index}
          totalBooks={books.length}
          moveBook={moveBook}
          canDrag={canDrag}
        />
      ))}
    </div>
  );
};

export default BookList;