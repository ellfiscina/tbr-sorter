'use client';

import { useCallback, useMemo, useState } from 'react';

import { useNotification } from '@/contexts/notification-context';
import { reorderBooks } from '@/lib/actions';
import { SORT_OPTIONS, SortOption, sortBooks } from '@/lib/sortBooks';
import { Book } from '@/lib/types';

import BookList from './book-list';
import UpNext from './up-next';

// Up Next plus the queue: below it on phones, beside it on wide screens. The sort is display-only: it decides which
// book shows as Up Next and the order below, but the saved order is never
// changed by it. "My order" shows the saved order again.
const ReadingQueue = ({ books }: { books: Book[] }) => {
  const [sort, setSort] = useState<SortOption>('custom');
  const isCustomOrder = sort === 'custom';
  const { showNotification } = useNotification();

  const shownBooks = useMemo(() => sortBooks(books, sort), [books, sort]);
  // Memoized so the list only resets its drag state when the books or sort change.
  const queue = useMemo(() => shownBooks.slice(1), [shownBooks]);

  // Dragging only happens in "My order", where Up Next is the saved first
  // book. Renumber the whole list 1, 2, 3, ... so no two books ever share a
  // position (this also repairs any duplicates saved earlier).
  const saveQueueOrder = useCallback(
    async (reordered: Book[]) => {
      const saved = await reorderBooks(
        [books[0], ...reordered].map((book, i) => ({ id: book.id, order: i + 1 }))
      ).catch(() => false);
      if (!saved) showNotification("Couldn't save the new order. Try again.", 'error');
      return saved;
    },
    [books, showNotification]
  );

  const upNext = (
    <UpNext books={books} nextBook={shownBooks[0]} onShowMyOrder={() => setSort('custom')} />
  );

  if (queue.length === 0) {
    return <div className="bg-cream/50 p-4 sm:p-6">{upNext}</div>;
  }

  return (
    <div className="queue-layout bg-cream/50 p-4 sm:p-6 lg:p-8">
      <div className="[grid-area:sort] flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
        <h2 className="hidden lg:block mr-auto text-base font-semibold text-accent">
          Queue · {queue.length} {queue.length === 1 ? 'book' : 'books'}
        </h2>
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
        {!isCustomOrder && (
          <p className="w-full text-xs text-gray-500 text-right">
            Choose &ldquo;My order&rdquo; to drag books again.
          </p>
        )}
      </div>

      {/* Stays in view beside a long queue on wide screens. */}
      <div className="[grid-area:next] lg:sticky lg:top-6">{upNext}</div>

      <div className="[grid-area:list]">
        <BookList initialBooks={queue} canDrag={isCustomOrder} onReorder={saveQueueOrder} />
      </div>
    </div>
  );
};

export default ReadingQueue;
