'use client'

import { ReactNode } from "react";

import { CheckCircle2, Shuffle } from "lucide-react";

import { useBookDetails } from "@/contexts/book-details-context";
import { useNotification } from "@/contexts/notification-context";
import { removeBook, reorderBooks } from "@/lib/actions";
import { Book } from "@/lib/types";

import BookCover from "./book-cover";
import SeriesMark from './series-mark';

interface UpNextProps {
  // All books in the saved order.
  books: Book[];
  // The book shown as Up Next: the first one in the current sort.
  nextBook: Book;
  // Switches the view back to the saved order.
  onShowMyOrder: () => void;
  // Shown above the card (the sort select).
  controls?: ReactNode;
}

const UpNext = ({ books, nextBook, onShowMyOrder, controls }: UpNextProps) => {
  const { showNotification } = useNotification();
  const { openDetails } = useBookDetails();

  const handleRandomPick = () => {
    if (books.length <= 1) return;

    const candidates = books.filter(book => book.id !== nextBook.id);
    const randomBook =
      candidates[Math.floor(Math.random() * candidates.length)];

    // The pick is saved as the first book of the saved order, so show that
    // order: with a sort active the pick wouldn't appear as Up Next.
    onShowMyOrder();
    showNotification(`Randomly picked: ${randomBook.title} by ${randomBook.author}`, "success");

    // Already first in the saved order (possible while sorted): nothing to save.
    const savedFirst = books[0];
    if (randomBook.id === savedFirst.id) return;

    const updates: typeof books = [];
    updates.push({
      ...randomBook,
      order: 0,
    });

    updates.push({
      ...savedFirst,
      order: 1,
    });

    for (const book of books) {
      if (
        book.id !== randomBook.id &&
        book.id !== savedFirst.id &&
        book.order < randomBook.order
      ) {
        updates.push({
          ...book,
          order: book.order + 1,
        });
      }
    }

    reorderBooks(updates);
  }

  const handleDelete = (id: string) => {
    removeBook(id);
    showNotification("This is your next read", "success");
  }

  return (
    <div className="p-6 bg-gradient-to-br from-accent/5 to-blush/5">
      {controls}
      <div
        className="bg-white rounded-3xl p-6 shadow-xl border-4 border-primary mb-6"
        role="region"
        aria-label="Next book to read"
      >
        <div className="text-center mb-4">
          <h1 className="text-accent text-xl font-bold">Up Next</h1>
        </div>
        <div className="flex flex-col sm:flex-row gap-6 items-center">
          <button
            type="button"
            onClick={() => openDetails(nextBook.id)}
            className="cursor-pointer bg-accent w-32 h-44 rounded-2xl flex items-center justify-center flex-shrink-0 overflow-hidden shadow-xl hover:scale-105 transition-transform focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
            aria-label={`Show details for ${nextBook.title} by ${nextBook.author}`}
          >
            <BookCover cover={nextBook.cover} width={128} height={176} iconSize={16} />
          </button>

          <div className="flex-1 text-center sm:text-left">
            <h2 className="text-2xl text-gray-900 mb-2">
              <button
                type="button"
                onClick={() => openDetails(nextBook.id)}
                className="cursor-pointer text-left hover:underline focus:outline-none focus:underline"
              >
                {nextBook.title}
              </button>
              {nextBook.in_series && (
                <span className="inline-block align-middle ml-2">
                  <SeriesMark className="w-4 h-4" />
                </span>
              )}
            </h2>
            <p className="text-gray-600 mb-6">by {nextBook.author}</p>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => handleDelete(nextBook.id)}
                className="cursor-pointer flex-1 px-6 py-3 bg-primary text-white rounded-2xl hover:bg-primary/90 active:scale-95 transition-all shadow-lg flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                aria-label={`Start reading ${nextBook.title}`}
              >
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                Pick book
              </button>
              <button
                onClick={handleRandomPick}
                disabled={books.length <= 1}
                className="cursor-pointer flex-1 px-6 py-3 bg-secondary text-white rounded-2xl hover:bg-secondary/90 active:scale-95 disabled:bg-gray-300 disabled:text-gray-500 transition-all shadow-lg flex items-center justify-center gap-2 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-secondary focus:ring-offset-2"
                aria-label="Pick a random book from your queue to read next"
                aria-disabled={books.length <= 1}
              >
                <Shuffle className="w-5 h-5" aria-hidden="true" />
                Random Pick
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="text-center">
        <p className="text-xs text-gray-500">
          Pick randomly or start reading • Reorder your queue below
        </p>
      </div>
    </div>
  )
}

export default UpNext;