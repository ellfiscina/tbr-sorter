import { BookDetails } from './types';

const OPEN_LIBRARY = 'https://openlibrary.org';
const OPEN_LIBRARY_COVERS = 'https://covers.openlibrary.org/b/id';

const NOT_FOUND: BookDetails = {
  pages: null,
  publishedYear: null,
  language: null,
  cover: null,
};

interface OpenLibraryEdition {
  number_of_pages?: number;
  pagination?: string;
  publish_date?: string;
  languages?: { key: string }[];
  covers?: number[];
}

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });

// Open Library language keys look like "/languages/eng" (MARC codes).
// "und" (undetermined) and "zxx" (no linguistic content) mean no language.
function toLanguageName(key?: unknown) {
  const code = typeof key === 'string' ? key.split('/').pop() : undefined;
  if (!code || code === 'und' || code === 'zxx') return null;

  try {
    return languageNames.of(code) ?? code;
  } catch {
    return code;
  }
}

// Keeps only plausible page counts, so an odd value from Open Library can't
// break the integer column write.
function toPages(value: unknown) {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value < 100_000
    ? value
    : null;
}

// Open Library dates are free text ("2003", "Sep 01, 2003", "c1990"): keep
// the first four-digit year not glued to other digits.
export function extractYear(value: unknown) {
  const year = typeof value === 'string'
    ? value.match(/(?<!\d)(1[0-9]{3}|20[0-9]{2})(?!\d)/)?.[1]
    : undefined;
  return year ? Number(year) : null;
}

// "xii, 309 p." -> 309
function parsePagination(pagination?: unknown) {
  const numbers = typeof pagination === 'string' ? pagination.match(/\d+/g) : null;
  return numbers ? toPages(Number(numbers[numbers.length - 1])) : null;
}

// Open Library sometimes lists -1 as a placeholder cover id.
function toCoverUrl(covers?: unknown) {
  const id = Array.isArray(covers)
    ? covers.find((c) => Number.isInteger(c) && c > 0)
    : undefined;
  return id ? `${OPEN_LIBRARY_COVERS}/${id}-L.jpg` : null;
}

/**
 * Looks up an edition on Open Library by ISBN.
 *
 * Returns null when the lookup could not be completed (network error, timeout,
 * server error), so the caller can try again later. A book Open Library does
 * not know returns details with every field null.
 */
export async function getBookDetails(isbn: string): Promise<BookDetails | null> {
  const cleanIsbn = isbn.replace(/[^0-9Xx]/g, '');
  if (!cleanIsbn) return NOT_FOUND;

  try {
    const res = await fetch(`${OPEN_LIBRARY}/isbn/${cleanIsbn}.json`, {
      signal: AbortSignal.timeout(5000),
      // Open Library asks clients to identify themselves.
      headers: { 'User-Agent': 'tbr-sorter' },
    });

    if (res.status === 404) return NOT_FOUND;
    if (!res.ok) return null;

    const edition = (await res.json()) as OpenLibraryEdition;

    return {
      pages: toPages(edition.number_of_pages) ?? parsePagination(edition.pagination),
      publishedYear: extractYear(edition.publish_date),
      language: toLanguageName(edition.languages?.[0]?.key),
      cover: toCoverUrl(edition.covers),
    };
  } catch (error) {
    console.error('Open Library lookup failed:', error);
    return null;
  }
}
