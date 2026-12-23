'use client'

import { CheckCircle2, Layers, Shuffle } from "lucide-react";

import { useBookDetails } from "@/contexts/book-details-context";
import { useNotification } from "@/contexts/notification-context";
import { reorderBooks } from "@/lib/actions";
import { Book } from "@/lib/types";
import { useRemoveBook } from "@/lib/useRemoveBook";

import BookCover from "./book-cover";

interface UpNextProps {
  // All books in the saved order.
  books: Book[];
  // The book shown as Up Next: the first one in the current sort.
  nextBook: Book;
  // Switches the view back to the saved order.
  onShowMyOrder: () => void;
}

const UpNext = ({ books, nextBook, onShowMyOrder }: UpNextProps) => {
  const { showNotification } = useNotification();
  const { openDetails } = useBookDetails();
  const removeWithUndo = useRemoveBook();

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

    reorderBooks(updates)
      .catch(() => false)
      .then((saved) => {
        if (!saved) showNotification("Couldn't save the pick. Try again.", 'error');
      });
  }

  // Picking a book takes it off the list, with Undo in case of a mis-tap.
  const handlePick = () => removeWithUndo(nextBook, 'This is your next read');

  return (
    <div
      className="bg-white rounded-3xl p-6 shadow-sm border-[3px] border-primary"
      role="region"
      aria-label="Next book to read"
    >
      <div className="text-center mb-4">
        <h1 className="text-accent text-xl font-bold">Up Next</h1>
      </div>
      {/* Side by side in the one-column layout's wider widths; stacked on
          phones and in the narrow left column of the two-column layout. */}
      <div className="flex flex-col sm:flex-row lg:flex-col gap-6 items-center">
        <div className="relative flex-shrink-0">
          <button
            type="button"
            onClick={() => openDetails(nextBook.id)}
            className="cursor-pointer bg-accent w-32 h-44 rounded-2xl flex items-center justify-center overflow-hidden shadow-xl hover:scale-105 transition-transform focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
            aria-label={`Show details for ${nextBook.title} by ${nextBook.author}${nextBook.in_series ? ', part of a series' : ''}`}
          >
            <BookCover cover={nextBook.cover} width={128} height={176} iconSize={16} />
          </button>
          {nextBook.in_series && (
            <span
              className="pointer-events-none absolute -top-2 -right-2 w-7 h-7 rounded-full bg-white shadow-md ring-1 ring-black/5 flex items-center justify-center"
              title="Part of a series"
            >
              <Layers className="w-4 h-4 text-primary" aria-hidden="true" />
            </span>
          )}
        </div>

        <div className="flex-1 w-full text-center sm:text-left lg:text-center">
          <h2 className="text-2xl text-gray-900 mb-2">
            <button
              type="button"
              onClick={() => openDetails(nextBook.id)}
              className="cursor-pointer hover:underline focus:outline-none focus:underline"
            >
              {nextBook.title}
            </button>
          </h2>
          <p className="text-gray-600 mb-6">by {nextBook.author}</p>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-3">
            <button
              onClick={handlePick}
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
  )
}

export default UpNext;