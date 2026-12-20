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
  title?: string;
  authors?: { key?: unknown }[];
  works?: { key?: unknown }[];
  by_statement?: string;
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

// Fetches an Open Library JSON document. Returns 'not-found' for a 404 and
// null when the request could not be completed (network error, timeout,
// server error), so the caller can try again later.
async function fetchOpenLibrary<T>(path: string): Promise<T | 'not-found' | null> {
  try {
    const res = await fetch(`${OPEN_LIBRARY}${path}.json`, {
      signal: AbortSignal.timeout(5000),
      // Open Library asks clients to identify themselves.
      headers: { 'User-Agent': 'tbr-sorter' },
    });

    if (res.status === 404) return 'not-found';
    if (!res.ok) return null;

    return (await res.json()) as T;
  } catch (error) {
    console.error('Open Library lookup failed:', error);
    return null;
  }
}

function toDetails(edition: OpenLibraryEdition): BookDetails {
  return {
    pages: toPages(edition.number_of_pages) ?? parsePagination(edition.pagination),
    publishedYear: extractYear(edition.publish_date),
    language: toLanguageName(edition.languages?.[0]?.key),
    cover: toCoverUrl(edition.covers),
  };
}

const cleanIsbn = (isbn: string) => isbn.replace(/[^0-9Xx]/g, '').toUpperCase();

/**
 * Looks up an edition on Open Library by ISBN.
 *
 * Returns null when the lookup could not be completed (network error, timeout,
 * server error), so the caller can try again later. A book Open Library does
 * not know returns details with every field null.
 */
export async function getBookDetails(isbn: string): Promise<BookDetails | null> {
  const clean = cleanIsbn(isbn);
  if (!clean) return NOT_FOUND;

  const edition = await fetchOpenLibrary<OpenLibraryEdition>(`/isbn/${clean}`);
  if (edition === 'not-found') return NOT_FOUND;
  return edition && toDetails(edition);
}

export type IsbnLookup =
  | { status: 'found'; title: string; author: string; details: BookDetails }
  | { status: 'not-found' }
  | { status: 'error' };

// Author names by Open Library key, shared across one batch so the same
// author is only fetched once.
export type AuthorCache = Map<string, Promise<string | null | 'not-found'>>;

// Only keys of the expected shape are fetched, so data from Open Library
// can't send the request anywhere else.
const KEY_PATTERNS = { authors: /^\/authors\/OL\d+A$/, works: /^\/works\/OL\d+W$/ };
const keyOf = (value: unknown, kind: keyof typeof KEY_PATTERNS) =>
  typeof value === 'string' && KEY_PATTERNS[kind].test(value) ? value : null;

const MAX_AUTHORS = 3;

async function authorName(key: string, cache: AuthorCache) {
  if (!cache.has(key)) {
    cache.set(
      key,
      fetchOpenLibrary<{ name?: unknown }>(key).then((author) =>
        author === 'not-found' || author === null
          ? author
          : typeof author.name === 'string' && author.name.trim()
            ? author.name.trim()
            : 'not-found'
      )
    );
  }
  return cache.get(key)!;
}

/**
 * Looks up everything needed to add a book from its ISBN alone: title,
 * author and the same details as getBookDetails.
 *
 * Editions rarely list their authors; the work they belong to does, so that
 * is the fallback.
 */
export async function lookupBookByIsbn(
  isbn: string,
  authorCache: AuthorCache = new Map()
): Promise<IsbnLookup> {
  const edition = await fetchOpenLibrary<OpenLibraryEdition>(`/isbn/${cleanIsbn(isbn)}`);
  if (edition === null) return { status: 'error' };
  if (edition === 'not-found') return { status: 'not-found' };

  const title = typeof edition.title === 'string' ? edition.title.trim() : '';
  if (!title) return { status: 'not-found' };

  let authorKeys = (edition.authors ?? []).map((a) => keyOf(a?.key, 'authors'));

  if (!authorKeys.some(Boolean)) {
    const workKey = keyOf(edition.works?.[0]?.key, 'works');
    if (workKey) {
      const work = await fetchOpenLibrary<{ authors?: { author?: { key?: unknown } }[] }>(workKey);
      if (work === null) return { status: 'error' };
      if (work !== 'not-found') {
        authorKeys = (work.authors ?? []).map((a) => keyOf(a?.author?.key, 'authors'));
      }
    }
  }

  const keys = [...new Set(authorKeys.filter((key): key is string => key !== null))]
    .slice(0, MAX_AUTHORS);
  const names = await Promise.all(keys.map((key) => authorName(key, authorCache)));
  if (names.includes(null)) return { status: 'error' };

  const found = names.filter((name): name is string => name !== 'not-found' && name !== null);
  const byStatement = typeof edition.by_statement === 'string' ? edition.by_statement.trim() : '';
  const author = found.join(', ') || byStatement || 'Unknown author';

  return { status: 'found', title, author, details: toDetails(edition) };
}
