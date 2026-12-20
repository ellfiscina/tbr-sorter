import { BookDetails } from './types';

const OPEN_LIBRARY = 'https://openlibrary.org';

interface OpenLibraryEdition {
  number_of_pages?: number;
  pagination?: string;
  publish_date?: string;
  languages?: { key: string }[];
}

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });

// Open Library language keys look like "/languages/eng" (MARC codes).
function toLanguageName(key?: string) {
  const code = key?.split('/').pop();
  if (!code) return null;

  try {
    return languageNames.of(code) ?? code;
  } catch {
    return code;
  }
}

// "xii, 309 p." -> 309
function parsePagination(pagination?: string) {
  const numbers = pagination?.match(/\d+/g);
  return numbers ? Number(numbers[numbers.length - 1]) : null;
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
  if (!cleanIsbn) {
    return { pages: null, publishedDate: null, language: null };
  }

  try {
    const res = await fetch(`${OPEN_LIBRARY}/isbn/${cleanIsbn}.json`, {
      signal: AbortSignal.timeout(5000),
    });

    if (res.status === 404) {
      return { pages: null, publishedDate: null, language: null };
    }
    if (!res.ok) return null;

    const edition = (await res.json()) as OpenLibraryEdition;

    return {
      pages: edition.number_of_pages ?? parsePagination(edition.pagination),
      publishedDate: edition.publish_date ?? null,
      language: toLanguageName(edition.languages?.[0]?.key),
    };
  } catch (error) {
    console.error('Open Library lookup failed:', error);
    return null;
  }
}
