import { Book } from './types';

export const SORT_OPTIONS = [
  { value: 'custom', label: 'My order' },
  { value: 'title-asc', label: 'Title (A–Z)' },
  { value: 'title-desc', label: 'Title (Z–A)' },
  { value: 'pages-asc', label: 'Pages (fewest first)' },
  { value: 'pages-desc', label: 'Pages (most first)' },
  { value: 'published-asc', label: 'Published (oldest first)' },
  { value: 'published-desc', label: 'Published (newest first)' },
] as const;

export type SortOption = (typeof SORT_OPTIONS)[number]['value'];

const titleCollator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

// Publication dates are free text from Open Library or the user ("2003",
// "Sep 01, 2003", "20 Luglio 2026"). Use the full date when it parses, else
// the first plausible year, else null (unknown).
export function publishedTime(value?: string | null) {
  if (!value) return null;

  // A four-digit year not glued to other digits; letters around it are fine
  // ("c1990", "1990s").
  const year = value.match(/(?<!\d)(1[0-9]{3}|20[0-9]{2})(?!\d)/)?.[1];
  if (!year) return null;

  // Date.parse also accepts odd strings and guesses; only trust it when it
  // agrees with the year written in the text.
  const parsed = Date.parse(value);
  if (!Number.isNaN(parsed) && new Date(parsed).getFullYear() === Number(year)) {
    return parsed;
  }

  return Date.UTC(Number(year), 0, 1);
}

function compareKnown<T>(a: T | null, b: T | null, compare: (a: T, b: T) => number, desc: boolean) {
  // Unknown values go last whichever way the list is sorted.
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return desc ? compare(b, a) : compare(a, b);
}

/**
 * Returns a sorted copy for display; the books' own order is untouched.
 * Ties keep their relative order from the user's list (sort is stable).
 */
export function sortBooks(books: Book[], option: SortOption) {
  if (option === 'custom') return books;

  const [field, direction] = option.split('-') as ['title' | 'pages' | 'published', 'asc' | 'desc'];
  const desc = direction === 'desc';

  return [...books].sort((a, b) => {
    switch (field) {
      case 'title':
        return compareKnown(a.title, b.title, titleCollator.compare, desc);
      case 'pages':
        return compareKnown(a.pages ?? null, b.pages ?? null, (x, y) => x - y, desc);
      case 'published':
        return compareKnown(
          publishedTime(a.published_date),
          publishedTime(b.published_date),
          (x, y) => x - y,
          desc
        );
    }
  });
}
