'use client';

import { useActionState, useEffect, useRef, useState } from 'react';

import { X } from 'lucide-react';
import { useFormStatus } from 'react-dom';

import { useModal } from '@/contexts/modal-context';
import { useNotification } from '@/contexts/notification-context';
import { addBook, addBooksByIsbn, AddByIsbnState, IsbnIssue } from '@/lib/actions';
import { MAX_ISBN_BATCH, normalizeIsbn, splitIsbns } from '@/lib/isbn';

const initialState = { success: null as boolean | null };
const initialIsbnState: AddByIsbnState = { added: null, issues: [], remaining: '' };

type Mode = 'isbn' | 'manual';

const ISSUE_TEXT: Record<IsbnIssue, string> = {
  invalid: "Doesn't look like an ISBN. Check for typos.",
  'in-list': 'Already in your list.',
  'not-found': 'Not found on Open Library.',
  error: "Couldn't reach Open Library. Try again.",
  'over-limit': `Over ${MAX_ISBN_BATCH} at a time. Submit again to add it.`,
};

const inputClass =
  'w-full px-4 py-3 bg-white rounded-2xl border-3 border-primary focus:outline-none focus:ring-4 focus:ring-accent/30 focus:border-accent transition-all shadow-sm';

function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="cursor-pointer flex-1 px-5 py-3 bg-primary text-white rounded-2xl hover:bg-primary/90 active:scale-95 disabled:bg-gray-300 disabled:text-gray-500 transition-all shadow-md disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-primary"
    >
      {pending ? pendingLabel : label}
    </button>
  );
}

const AddBookModal = () => {
  const { isOpen, closeModal } = useModal();
  const { showNotification } = useNotification();

  // Kept here, not in the forms, so the typed ISBNs and their problems
  // survive switching tabs and closing the modal.
  const [mode, setMode] = useState<Mode>('isbn');
  const [isbnText, setIsbnText] = useState('');
  const [issues, setIssues] = useState<AddByIsbnState['issues']>([]);
  // The ISBN handed to the manual form by "Add manually".
  const [manualIsbn, setManualIsbn] = useState('');

  const [state, action] = useActionState(addBook, initialState);

  const [, isbnAction] = useActionState(
    async (prev: AddByIsbnState, formData: FormData) => {
      const result = await addBooksByIsbn(prev, formData);

      setIsbnText(result.remaining);
      setIssues(result.issues);

      if (result.error) {
        showNotification(result.error, 'error');
        return result;
      }

      const added = result.added ?? [];
      const inList = result.issues.filter((i) => i.issue === 'in-list').length;
      const parts = [
        added.length === 1 ? `Added "${added[0]}"` : added.length > 1 ? `Added ${added.length} books` : '',
        inList ? `${inList} already in your list` : '',
      ].filter(Boolean);
      if (parts.length > 0) showNotification(parts.join(' · '), added.length > 0 ? 'success' : 'info');

      // Stays open while something is left to fix.
      if (!result.remaining) closeModal();

      return result;
    },
    initialIsbnState
  );

  const modalRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const isbnInputRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // The last result already acted on. `state` keeps its value after the modal
  // closes, so without this the effect re-ran on reopen (closeModal is a new
  // function each render), showed "added" again and closed the modal.
  const handledState = useRef(state);

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'isbn') isbnInputRef.current?.focus();
    else titleInputRef.current?.focus();
  }, [isOpen, mode]);

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeModal();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeModal]);

  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;

    if (state.success === true) {
      showNotification('Book added with success', 'success');
      formRef.current?.reset();
      closeModal();
    }

    if (state.success === false) {
      showNotification('Something went wrong', 'error');
    }
  }, [state, showNotification, closeModal]);

  const addManually = (isbn: string) => {
    setManualIsbn(isbn);
    setMode('manual');
  };

  // A book added by hand from the ISBN list is done there too; the next open
  // shows what's left of the list.
  const onManualSubmit = (formData: FormData) => {
    const isbn = normalizeIsbn(formData.get('isbn')?.toString() ?? '');
    if (isbn && isbn === normalizeIsbn(manualIsbn)) {
      setIsbnText((text) =>
        text.split('\n').filter((line) => normalizeIsbn(line) !== isbn).join('\n')
      );
      setManualIsbn('');
      setMode('isbn');
    }
    return action(formData);
  };

  // Only what's still in the box, so the list follows edits to it. Books
  // already in the list were reported in the toast.
  const inBox = new Set(splitIsbns(isbnText).map(normalizeIsbn));
  const shownIssues = issues.filter(
    (i) => i.issue !== 'in-list' && inBox.has(normalizeIsbn(i.isbn))
  );

  if (!isOpen) return null;

  const tabClass = (tab: Mode) =>
    `cursor-pointer flex-1 py-2 rounded-xl text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-primary ${
      mode === tab ? 'bg-primary text-white shadow-sm' : 'text-gray-700 hover:bg-white'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center sm:justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-book-title"
    >
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm"
        onClick={closeModal}
        aria-hidden="true"
      />

      <div
        ref={modalRef}
        tabIndex={-1}
        className="relative w-full sm:max-w-md max-h-[100dvh] overflow-y-auto bg-cream sm:rounded-3xl shadow-2xl animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 duration-300 border-4 border-accent"
      >
        <div className="flex items-center justify-between px-6 py-5 border-b-4 border-accent">
          <h2 id="add-book-title" className="text-2xl text-gray-800">Add Books</h2>
          <button
            onClick={closeModal}
            className="p-2 rounded-full bg-white hover:bg-blush active:scale-95 transition-all shadow-md focus:outline-none focus:ring-2 focus:ring-primary"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5 text-gray-700" />
          </button>
        </div>

        <div className="px-6 pt-5">
          <div className="flex gap-1 p-1 bg-blush/60 rounded-2xl" role="tablist" aria-label="How to add">
            <button type="button" role="tab" aria-selected={mode === 'isbn'} className={tabClass('isbn')} onClick={() => setMode('isbn')}>
              By ISBN
            </button>
            <button type="button" role="tab" aria-selected={mode === 'manual'} className={tabClass('manual')} onClick={() => setMode('manual')}>
              Manually
            </button>
          </div>
        </div>

        {/* Both forms stay rendered so neither loses what was typed. */}
        <form action={isbnAction} className={`p-6 text-gray-600 ${mode === 'isbn' ? '' : 'hidden'}`}>
          <div className="mb-4">
            <label htmlFor="isbns" className="block text-sm text-gray-700 mb-2">
              ISBNs
            </label>
            <textarea
              ref={isbnInputRef}
              id="isbns"
              name="isbns"
              rows={5}
              value={isbnText}
              onChange={(e) => setIsbnText(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              aria-describedby="isbns-hint"
              className={`${inputClass} font-mono text-sm resize-y`}
              placeholder={'9780439554930\n978-0-14-143951-8'}
            />
            <p id="isbns-hint" className="mt-2 text-xs text-gray-500">
              One per line, or separated by spaces or commas. Up to {MAX_ISBN_BATCH} at a time.
              Title, author, cover and details come from Open Library.
            </p>
          </div>

          {shownIssues.length > 0 && (
            <ul className="mb-4 space-y-2 text-sm" aria-live="polite">
              {shownIssues.map(({ isbn, issue }) => (
                <li key={isbn} className="flex items-center gap-2 bg-white rounded-xl px-3 py-2 shadow-sm">
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-gray-800 truncate">{isbn}</div>
                    <div className="text-gray-500">{ISSUE_TEXT[issue]}</div>
                  </div>
                  {issue === 'not-found' && (
                    <button
                      type="button"
                      onClick={() => addManually(isbn)}
                      className="cursor-pointer shrink-0 px-3 py-1.5 rounded-xl bg-blush/60 text-gray-800 hover:bg-blush active:scale-95 transition-all focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      Add manually
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={closeModal}
              className="flex-1 px-5 py-3 bg-white text-gray-700 rounded-2xl hover:bg-gray-50 active:scale-95 transition-all shadow-md border-2 border-gray-200 focus:outline-none focus:ring-2 focus:ring-primary"
            >
              Cancel
            </button>

            <SubmitButton label="Add books" pendingLabel="Looking up…" />
          </div>
        </form>

        <form
          ref={formRef}
          action={onManualSubmit}
          className={`p-6 text-gray-600 ${mode === 'manual' ? '' : 'hidden'}`}
        >
          <div className="mb-4">
            <label htmlFor="title" className="block text-sm text-gray-700 mb-2">
              Book Title
            </label>
            <input
              ref={titleInputRef}
              id="title"
              name="title"
              type="text"
              required
              className={inputClass}
              placeholder="Enter book title"
            />
          </div>

          <div className="mb-4">
            <label htmlFor="author" className="block text-sm text-gray-700 mb-2">
              Author
            </label>
            <input
              id="author"
              name="author"
              type="text"
              required
              className={inputClass}
              placeholder="Enter author name"
            />
          </div>

          <div className="mb-4">
            <label htmlFor="isbn" className="block text-sm text-gray-700 mb-2">
              ISBN to find image <span className="text-gray-500">(optional)</span>
            </label>
            <input
              key={manualIsbn}
              id="isbn"
              name="isbn"
              type="text"
              defaultValue={manualIsbn}
              className={inputClass}
              placeholder="9780439554930"
            />
          </div>

          <div className="mb-6">
            <label htmlFor="in_series" className="flex items-center gap-3 cursor-pointer select-none text-sm text-gray-700">
              <input
                id="in_series"
                name="in_series"
                type="checkbox"
                className="w-5 h-5 rounded accent-primary cursor-pointer"
              />
              Part of a series
            </label>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={closeModal}
              className="flex-1 px-5 py-3 bg-white text-gray-700 rounded-2xl hover:bg-gray-50 active:scale-95 transition-all shadow-md border-2 border-gray-200 focus:outline-none focus:ring-2 focus:ring-primary"
            >
              Cancel
            </button>

            <SubmitButton label="Add Book" pendingLabel="Adding…" />
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddBookModal;
