'use client';

import { useEffect, useRef } from 'react';

import { X } from 'lucide-react';

import { useBookDetails } from '@/contexts/book-details-context';
import { Book } from '@/lib/types';

import BookCover from './book-cover';

const BookDetailsModal = ({ books }: { books: Book[] }) => {
  const { selectedBookId, closeDetails } = useBookDetails();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const book = books.find(b => b.id === selectedBookId);

  // The book was removed (e.g. picked) while the modal was open.
  useEffect(() => {
    if (selectedBookId && !book) closeDetails();
  }, [selectedBookId, book, closeDetails]);

  useEffect(() => {
    if (!book) return;
    closeButtonRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDetails();
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [book, closeDetails]);

  if (!book) return null;

  const details = [
    { label: 'Pages', value: book.pages ?? '—' },
    { label: 'Published', value: book.published_date ?? '—' },
    { label: 'Language', value: book.language ?? '—' },
    { label: 'ISBN', value: book.isbn || '—' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center sm:justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-details-title"
    >
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm"
        onClick={closeDetails}
        aria-hidden="true"
      />

      <div className="relative w-full sm:max-w-md bg-cream sm:rounded-3xl shadow-2xl border-4 border-accent">
        <div className="flex items-center justify-between px-6 py-5 border-b-4 border-accent">
          <h2 className="text-2xl text-gray-800">Book Details</h2>
          <button
            ref={closeButtonRef}
            onClick={closeDetails}
            className="cursor-pointer p-2 rounded-full bg-white hover:bg-blush active:scale-95 transition-all shadow-md focus:outline-none focus:ring-2 focus:ring-primary"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5 text-gray-700" />
          </button>
        </div>

        <div className="p-6 flex flex-col sm:flex-row gap-6 items-center sm:items-start">
          <div
            className="bg-primary w-32 h-44 rounded-2xl flex items-center justify-center flex-shrink-0 overflow-hidden shadow-xl"
            aria-hidden="true"
          >
            <BookCover cover={book.cover} width={128} height={176} iconSize={16} />
          </div>

          <div className="flex-1 min-w-0 w-full">
            <h3 id="book-details-title" className="text-xl text-gray-900 break-words">
              {book.title}
            </h3>
            <p className="text-gray-600 mb-4">by {book.author}</p>

            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              {details.map(({ label, value }) => (
                <div key={label} className="contents">
                  <dt className="text-gray-500">{label}</dt>
                  <dd className="text-gray-900 break-words">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BookDetailsModal;
