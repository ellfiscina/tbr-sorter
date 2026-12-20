import { after } from 'next/server';

import { Account, Profile } from 'next-auth';
import postgres from 'postgres';

import { auth } from './auth';
import { getBookDetails } from './getBookDetails';
import { mapWithLimit } from './mapWithLimit';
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

// Looks up books that have an ISBN but no completed lookup yet (added before
// these columns existed, or whose lookup failed) and saves what it finds.
// Runs after the page is sent, so a slow or unreachable Open Library never
// holds up the page; the details show from the next load.
export async function fillMissingDetails(books: Book[]) {
  const pending = books.filter((book) => book.isbn && !book.details_fetched_at);
  if (pending.length === 0) return;

  // Request data (the session) can't be read inside after(), so read it now.
  const session = await auth();
  if (!session?.user?.id) return;
  const userId = session.user.id;

  after(() =>
    mapWithLimit(pending, 5, async (book) => {
      try {
        const details = await getBookDetails(book.isbn!);
        if (details) await mergeLookedUpDetails(userId, book.id, book.isbn!, details);
      } catch (error) {
        console.error('Failed to save looked-up details:', error);
      }
    })
  );
}

// Fills only the fields that are empty, so a lookup never overwrites what the
// user typed in. Writes nothing if the book's ISBN changed or it was looked up
// since this lookup started (another tab, or an edit), so a stale lookup
// can't land on the wrong edition.
async function mergeLookedUpDetails(
  userId: string,
  id: string,
  isbn: string,
  details: BookDetails
) {
  await sql`
    UPDATE book
    SET pages = COALESCE(pages, ${details.pages}),
        published_year = COALESCE(published_year, ${details.publishedYear}),
        language = COALESCE(language, ${details.language}),
        cover = COALESCE(cover, ${details.cover}),
        details_fetched_at = now()
    WHERE id = ${id}
      AND user_id = ${userId}
      AND isbn = ${isbn}
      AND details_fetched_at IS NULL`;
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

// The user's ISBNs, digits only, to skip books already in the list.
export async function fetchIsbns() {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  const rows = await sql<{ isbn: string }[]>`
    SELECT upper(regexp_replace(isbn, '[^0-9Xx]', '', 'g')) AS isbn
    FROM book
    WHERE user_id = ${session.user.id} AND isbn IS NOT NULL`;

  return new Set(rows.map((row) => row.isbn));
}

export async function createBook(
  title: string,
  author: string,
  isbn?: string,
  details?: BookDetails | null,
  inSeries = false
) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    const result = await sql<Book[]>`
      INSERT INTO book (
        user_id, title, author, isbn, "order",
        pages, published_year, language, cover, details_fetched_at, in_series
      )
      VALUES (
        ${session.user.id},
        ${title},
        ${author},
        ${isbn || null},
        (SELECT COALESCE(MAX("order"), 0) + 1 FROM book WHERE user_id = ${session.user.id}),
        ${details?.pages ?? null},
        ${details?.publishedYear ?? null},
        ${details?.language ?? null},
        ${details?.cover ?? null},
        ${details ? new Date() : null},
        ${inSeries}
      )
      RETURNING *`;

    return result[0];
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to create book.');
  }
}

// A removed book, checked field by field before it goes back in.
export interface RestorableBook {
  id: string | number;
  title: string;
  author: string;
  isbn: string | null;
  order: number;
  pages: number | null;
  publishedYear: number | null;
  language: string | null;
  cover: string | null;
  inSeries: boolean;
  detailsFetchedAt: Date | null;
}

export interface BookEdit {
  title: string;
  author: string;
  isbn: string | null;
  pages: number | null;
  publishedYear: number | null;
  language: string | null;
  cover: string | null;
  inSeries: boolean;
}

// Saves the user's edits. detailsFetchedAt: undefined keeps the lookup marker
// as it is; null marks the book for a new lookup on the next page load.
export async function updateBook(
  id: string,
  edit: BookEdit,
  detailsFetchedAt: Date | null | undefined
) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    const result = await sql<Book[]>`
      UPDATE book
      SET title = ${edit.title},
          author = ${edit.author},
          isbn = ${edit.isbn},
          pages = ${edit.pages},
          published_year = ${edit.publishedYear},
          language = ${edit.language},
          cover = ${edit.cover},
          in_series = ${edit.inSeries},
          details_fetched_at = ${
            detailsFetchedAt === undefined ? sql`details_fetched_at` : detailsFetchedAt
          }
      WHERE id = ${id} AND user_id = ${session.user.id}
      RETURNING *`;

    return result[0] ?? null;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to update book.');
  }
}

export async function deleteBook(id: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    // The removed row goes back to the browser, which can hand it to
    // restoreBook to undo the removal.
    const result = await sql<Book[]>`
      DELETE FROM book
      WHERE id = ${id} AND user_id = ${session.user.id}
      RETURNING *`;
    return result[0] ?? null;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to delete book.');
  }
}

// Puts a removed book back where it was. If another book has taken its
// position since, that one and those after it move down one place.
export async function restoreBook(book: RestorableBook) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');
  const userId = session.user.id;

  try {
    return await sql.begin(async (tx) => {
      await tx`
        UPDATE book SET "order" = "order" + 1
        WHERE user_id = ${userId}
          AND "order" >= ${book.order}
          AND EXISTS (SELECT 1 FROM book WHERE user_id = ${userId} AND "order" = ${book.order})`;

      const result = await tx`
        INSERT INTO book (
          id, user_id, title, author, isbn, "order",
          pages, published_year, language, cover, in_series, details_fetched_at
        )
        VALUES (
          ${book.id}, ${userId}, ${book.title}, ${book.author}, ${book.isbn}, ${book.order},
          ${book.pages}, ${book.publishedYear}, ${book.language}, ${book.cover},
          ${book.inSeries}, ${book.detailsFetchedAt}
        )
        ON CONFLICT (id) DO NOTHING
        RETURNING id`;
      return result.length > 0;
    });
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to restore book.');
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
