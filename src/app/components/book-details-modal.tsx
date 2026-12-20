'use client';

import { useActionState, useEffect, useRef, useState } from 'react';

import { Layers, Pencil, Trash2, X } from 'lucide-react';
import { useFormStatus } from 'react-dom';

import { useBookDetails } from '@/contexts/book-details-context';
import { useNotification } from '@/contexts/notification-context';
import { editBook, EditBookState } from '@/lib/actions';
import { Book } from '@/lib/types';
import { useRemoveBook } from '@/lib/useRemoveBook';

import StackedCover from './stacked-cover';

const inputClass =
  'w-full px-4 py-2 bg-white rounded-2xl border-3 border-primary focus:outline-none focus:ring-4 focus:ring-accent/30 focus:border-accent transition-all shadow-sm';

const BookView = ({ book, onEdit }: { book: Book; onEdit: () => void }) => {
  const removeWithUndo = useRemoveBook();
  const details = [
    { label: 'Pages', value: book.pages ?? '—' },
    { label: 'Published', value: book.published_year ?? '—' },
    { label: 'Language', value: book.language ?? '—' },
    { label: 'ISBN', value: book.isbn || '—' },
  ];

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row gap-6 items-center sm:items-start">
        <StackedCover
          cover={book.cover}
          inSeries={book.in_series}
          width={128}
          height={176}
          iconSize={16}
          rounded="rounded-2xl"
        />

        <div className="flex-1 min-w-0 w-full">
          <h3 id="book-details-title" className="text-xl text-gray-900 break-words">
            {book.title}
          </h3>
          <p className="text-gray-600 mb-4">by {book.author}</p>
          {book.in_series && (
            <p className="-mt-2 mb-4 flex items-center gap-1.5 text-sm text-gray-500">
              <Layers className="w-4 h-4" aria-hidden="true" />
              Part of a series
            </p>
          )}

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

      <button
        type="button"
        onClick={onEdit}
        className="cursor-pointer mt-6 w-full px-5 py-3 bg-white text-gray-700 rounded-2xl hover:bg-gray-50 active:scale-95 transition-all shadow-md border-2 border-gray-200 flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-primary"
      >
        <Pencil className="w-4 h-4" aria-hidden="true" />
        Edit
      </button>

      {/* Out of the list, so it takes a deliberate tap; Undo in the toast
          puts the book back. The modal closes once the book is gone. */}
      <div className="mt-5 pt-4 border-t border-gray-200 flex justify-center">
        <button
          type="button"
          onClick={() => removeWithUndo(book, 'Book removed')}
          className="cursor-pointer px-4 py-2.5 rounded-xl text-secondary hover:bg-secondary/10 active:scale-95 transition-all flex items-center gap-2 focus:outline-none focus:ring-2 focus:ring-secondary"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
          Remove from list
        </button>
      </div>
    </div>
  );
};

function SaveButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="cursor-pointer flex-1 px-5 py-3 bg-primary text-white rounded-2xl hover:bg-primary/90 active:scale-95 disabled:bg-gray-300 disabled:text-gray-500 transition-all shadow-md disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-primary"
    >
      {pending ? 'Saving…' : 'Save'}
    </button>
  );
}

const initialState: EditBookState = { success: null };

const BookEditForm = ({ book, onDone }: { book: Book; onDone: () => void }) => {
  const { showNotification } = useNotification();
  const [state, action] = useActionState(editBook, initialState);
  const firstInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstInputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (state.success) {
      showNotification('Book updated', 'success');
      onDone();
    }
  }, [state, showNotification, onDone]);

  const fields = [
    { name: 'title', label: 'Title', value: book.title, required: true },
    { name: 'author', label: 'Author', value: book.author, required: true },
    { name: 'isbn', label: 'ISBN', value: book.isbn },
    { name: 'pages', label: 'Pages', value: book.pages, type: 'number' },
    { name: 'published_year', label: 'Published (year)', value: book.published_year, type: 'number' },
    { name: 'language', label: 'Language', value: book.language },
    { name: 'cover', label: 'Cover image URL', value: book.cover, type: 'url', full: true },
  ];

  return (
    <form action={action} className="p-6 text-gray-600">
      <h3 id="book-details-title" className="sr-only">
        Edit {book.title}
      </h3>
      <input type="hidden" name="id" value={book.id} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        {fields.map(({ name, label, value, required, type, full }, i) => (
          <div key={name} className={i < 2 || full ? 'sm:col-span-2' : ''}>
            <label htmlFor={`edit-${name}`} className="block text-sm text-gray-700 mb-1">
              {label}
            </label>
            <input
              ref={i === 0 ? firstInputRef : undefined}
              id={`edit-${name}`}
              name={name}
              type={type ?? 'text'}
              min={type === 'number' ? (name === 'published_year' ? 1000 : 1) : undefined}
              required={required}
              defaultValue={state.values?.[name] ?? value ?? ''}
              placeholder={name === 'cover' ? 'https://m.media-amazon.com/images/…' : undefined}
              className={inputClass}
            />
          </div>
        ))}
      </div>

      <div className="mb-4">
        <label htmlFor="edit-in_series" className="flex items-center gap-3 cursor-pointer select-none text-sm text-gray-700">
          <input
            id="edit-in_series"
            name="in_series"
            type="checkbox"
            defaultChecked={state.values ? state.values.in_series === 'on' : Boolean(book.in_series)}
            className="w-5 h-5 rounded accent-primary cursor-pointer"
          />
          Part of a series
        </label>
      </div>

      <p className="text-xs text-gray-500 mb-4">
        For a cover, right-click the cover on Goodreads or Amazon and copy the image
        address. Changing the ISBN updates the fields you didn&apos;t change, and the
        cover unless you pasted one, from Open Library.
      </p>

      {state.error && (
        <p className="text-sm text-error mb-4" role="alert">
          {state.error}
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={onDone}
          className="cursor-pointer flex-1 px-5 py-3 bg-white text-gray-700 rounded-2xl hover:bg-gray-50 active:scale-95 transition-all shadow-md border-2 border-gray-200 focus:outline-none focus:ring-2 focus:ring-primary"
        >
          Cancel
        </button>
        <SaveButton />
      </div>
    </form>
  );
};

const BookDetailsContent = ({ book }: { book: Book }) => {
  const [isEditing, setIsEditing] = useState(false);

  return isEditing ? (
    <BookEditForm book={book} onDone={() => setIsEditing(false)} />
  ) : (
    <BookView book={book} onEdit={() => setIsEditing(true)} />
  );
};

const BookDetailsModal = ({ books }: { books: Book[] }) => {
  const { selectedBookId, closeDetails } = useBookDetails();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const book = books.find(b => b.id === selectedBookId);
  const isOpen = Boolean(book);

  // The book was removed (e.g. picked) while the modal was open.
  useEffect(() => {
    if (selectedBookId && !book) closeDetails();
  }, [selectedBookId, book, closeDetails]);

  useEffect(() => {
    if (!isOpen) return;
    closeButtonRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDetails();
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeDetails]);

  if (!book) return null;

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

      <div className="relative w-full sm:max-w-md max-h-[100dvh] overflow-y-auto bg-cream sm:rounded-3xl shadow-2xl border-4 border-accent">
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

        {/* Keyed so switching books starts back in view mode. */}
        <BookDetailsContent key={book.id} book={book} />
      </div>
    </div>
  );
};

export default BookDetailsModal;
