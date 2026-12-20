// Each ISBN takes up to three Open Library requests, so one batch is capped
// to keep a submit well within the server's time limit.
export const MAX_ISBN_BATCH = 30;

// Digits only (and a final X for ISBN-10), as typed with or without hyphens.
export const normalizeIsbn = (value: string) => value.replace(/[^0-9Xx]/g, '').toUpperCase();

// Checks the length and the check digit, which catches most typos.
export function isValidIsbn(isbn: string) {
  if (/^\d{9}[\dX]$/.test(isbn)) {
    const sum = [...isbn].reduce(
      (total, char, i) => total + (char === 'X' ? 10 : Number(char)) * (10 - i),
      0
    );
    return sum % 11 === 0;
  }

  if (/^\d{13}$/.test(isbn)) {
    const sum = [...isbn].reduce((total, char, i) => total + Number(char) * (i % 2 ? 3 : 1), 0);
    return sum % 10 === 0;
  }

  return false;
}

// Splits pasted text into ISBNs: one per line, or separated by spaces,
// commas or semicolons. Hyphens inside an ISBN are fine.
export const splitIsbns = (text: string) =>
  text.split(/[\s,;]+/).map((part) => part.trim()).filter(Boolean);
