import { Account, Profile } from 'next-auth';
import postgres from 'postgres';

import { auth } from './auth';
import { getBookDetails } from './getBookDetails';
import { Book, BookDetails, UserId } from './types';

const sql = postgres(process.env.POSTGRES_URL!, { ssl: 'require' });

export async function fetchBooks() {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    return await sql<Book[]>`
      SELECT *
      FROM book
      WHERE user_id = ${session.user.id}
      ORDER BY book.order`;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to fetch the list of books.');
  }
}

// Runs fn over items with at most `limit` running at once, so a long list
// doesn't fire hundreds of requests at Open Library together.
async function mapWithLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length);
  let next = 0;

  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  };

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// Looks up a book on Open Library and fills its empty fields. Returns the
// updated book, or null if the lookup could not be completed.
async function lookUpAndMerge(book: Book) {
  if (!book.isbn) return null;

  const details = await getBookDetails(book.isbn);
  if (!details) return null;

  return mergeBookDetails(book.id, details);
}

// Looks up books that have an ISBN but no completed lookup yet (added before
// these columns existed, or whose lookup failed) and saves what it finds.
export async function fillMissingDetails(books: Book[]) {
  return mapWithLimit(books, 5, async (book) => {
    if (!book.isbn || book.details_fetched_at) return book;
    return (await lookUpAndMerge(book)) ?? book;
  });
}

// Looks up every book with an ISBN that is missing any detail, including books
// looked up before. Returns how many were checked and how many gained details.
export async function refreshMissingDetails() {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  const books = await sql<Book[]>`
    SELECT *
    FROM book
    WHERE user_id = ${session.user.id}
      AND isbn IS NOT NULL AND isbn <> ''
      AND (pages IS NULL OR published_date IS NULL OR language IS NULL OR cover IS NULL)`;

  const results = await mapWithLimit(books, 5, async (book) => {
    const updated = await lookUpAndMerge(book);
    if (!updated) return { failed: true, improved: false };

    const improved = (['pages', 'published_date', 'language', 'cover'] as const).some(
      (field) => book[field] == null && updated[field] != null
    );
    return { failed: false, improved };
  });

  return {
    checked: books.length,
    improved: results.filter((r) => r.improved).length,
    failed: results.filter((r) => r.failed).length,
  };
}

export async function fetchBook(id: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    const result = await sql<Book[]>`
      SELECT *
      FROM book
      WHERE id = ${id} AND user_id = ${session.user.id}`;

    return result[0] ?? null;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to fetch the book.');
  }
}

export async function createBook(
  title: string,
  author: string,
  isbn?: string,
  details?: BookDetails | null
) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    const result = await sql<Book[]>`
      INSERT INTO book (
        user_id, title, author, isbn, "order",
        pages, published_date, language, cover, details_fetched_at
      )
      VALUES (
        ${session.user.id},
        ${title},
        ${author},
        ${isbn || null},
        (SELECT COALESCE(MAX("order"), 0) + 1 FROM book WHERE user_id = ${session.user.id}),
        ${details?.pages ?? null},
        ${details?.publishedDate ?? null},
        ${details?.language ?? null},
        ${details?.cover ?? null},
        ${details ? new Date() : null}
      )
      RETURNING *`;

    return result[0];
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to create book.');
  }
}

export interface BookEdit {
  title: string;
  author: string;
  isbn: string | null;
  pages: number | null;
  publishedDate: string | null;
  language: string | null;
}

// Saves the user's edits. When the ISBN changes, the cover and lookup marker
// are cleared, since they belonged to the old edition.
export async function updateBook(id: string, edit: BookEdit, isbnChanged: boolean) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    const result = await sql<Book[]>`
      UPDATE book
      SET title = ${edit.title},
          author = ${edit.author},
          isbn = ${edit.isbn},
          pages = ${edit.pages},
          published_date = ${edit.publishedDate},
          language = ${edit.language},
          cover = ${isbnChanged ? null : sql`cover`},
          details_fetched_at = ${isbnChanged ? null : sql`details_fetched_at`}
      WHERE id = ${id} AND user_id = ${session.user.id}
      RETURNING *`;

    return result[0] ?? null;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to update book.');
  }
}

// Fills only the fields that are empty, so a lookup never overwrites what the
// user typed in.
export async function mergeBookDetails(id: string, details: BookDetails) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    const result = await sql<Book[]>`
      UPDATE book
      SET pages = COALESCE(pages, ${details.pages}),
          published_date = COALESCE(published_date, ${details.publishedDate}),
          language = COALESCE(language, ${details.language}),
          cover = COALESCE(cover, ${details.cover}),
          details_fetched_at = now()
      WHERE id = ${id} AND user_id = ${session.user.id}
      RETURNING *`;

    return result[0] ?? null;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to update book details.');
  }
}

export async function deleteBook(id: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    await sql`
      DELETE FROM book
      WHERE id = ${id} AND user_id = ${session.user.id}`;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to delete book.');
  }
}

export async function updateBookOrder(bookId: string, newOrder: number) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    await sql`
      UPDATE book
      SET "order" = ${newOrder}
      WHERE id = ${bookId} AND user_id = ${session.user.id}`;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to update book order.');
  }
}

export async function updateBooksOrder(books: { id: string; order: number }[]) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    await sql.begin(async (sql) => {
      for (const book of books) {
        await sql`
          UPDATE book
          SET "order" = ${book.order}
          WHERE id = ${book.id} AND user_id = ${session.user.id}`;
      }
    });
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to update books order.');
  }
}

export async function upsertUser(account: Account, profile: Profile) {
  const users = await sql<UserId[]>`
    INSERT INTO users (
      provider,
      provider_account_id,
      email,
      name
    )
    VALUES (
      ${account.provider},
      ${account.providerAccountId},
      ${profile.email!},
      ${profile.name ?? null}
    )
    ON CONFLICT (provider, provider_account_id)
    DO UPDATE SET
      email = EXCLUDED.email,
      name = EXCLUDED.name
    RETURNING id
  `;

  return users[0].id;
}
