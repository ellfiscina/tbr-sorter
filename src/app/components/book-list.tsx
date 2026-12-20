'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { reorderBooks } from '@/lib/actions';
import { SORT_OPTIONS, SortOption, sortBooks } from '@/lib/sortBooks';
import { Book } from '@/lib/types';

import BookItem from './book-item';

const BookList = ({ initialBooks }: { initialBooks: Book[] }) => {
  const [books, setBooks] = useState(initialBooks);
  const [prevInitialBooks, setPrevInitialBooks] = useState(initialBooks);

  // Display-only: the order saved in the database is never changed by this.
  // "My order" (custom) shows the saved order again.
  const [sort, setSort] = useState<SortOption>('custom');
  const isCustomOrder = sort === 'custom';
  const shownBooks = useMemo(() => sortBooks(books, sort), [books, sort]);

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
    <div>
      <div className="flex items-center justify-end gap-2 mb-3">
        <label htmlFor="sort-books" className="text-sm text-gray-500">
          Sort by
        </label>
        <select
          id="sort-books"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortOption)}
          className="cursor-pointer px-3 py-2 bg-white text-sm text-gray-700 rounded-2xl border-2 border-primary focus:outline-none focus:ring-4 focus:ring-accent/30 focus:border-accent transition-all shadow-sm"
        >
          {SORT_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {!isCustomOrder && (
        <p className="text-xs text-gray-500 text-right -mt-1 mb-3">
          Choose &ldquo;My order&rdquo; to drag books again.
        </p>
      )}

      <div className="space-y-3" role="list" aria-label="Reading queue">
        {shownBooks.map((book, index) => (
          <BookItem
            key={book.id}
            book={book}
            index={index}
            totalBooks={shownBooks.length}
            moveBook={moveBook}
            canDrag={isCustomOrder}
          />
        ))}
      </div>
    </div>
  );
};

export default BookList;