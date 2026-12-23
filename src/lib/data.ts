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
      WHERE user_id = ${session.user.id} AND deleted_at IS NULL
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
      AND details_fetched_at IS NULL
      AND deleted_at IS NULL`;
}

export async function fetchBook(id: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    const result = await sql<Book[]>`
      SELECT *
      FROM book
      WHERE id = ${id} AND user_id = ${session.user.id} AND deleted_at IS NULL`;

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
    WHERE user_id = ${session.user.id} AND isbn IS NOT NULL AND deleted_at IS NULL`;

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
        (SELECT COALESCE(MAX("order"), 0) + 1 FROM book WHERE user_id = ${session.user.id} AND deleted_at IS NULL),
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
      WHERE id = ${id} AND user_id = ${session.user.id} AND deleted_at IS NULL
      RETURNING *`;

    return result[0] ?? null;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to update book.');
  }
}

// Marks the book removed rather than deleting it, so Undo can bring it back.
// Books removed more than a day ago are deleted for good on the way.
// Returns whether a book was removed.
export async function deleteBook(id: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');
  const userId = session.user.id;

  try {
    const result = await sql`
      UPDATE book SET deleted_at = now()
      WHERE id = ${id} AND user_id = ${userId} AND deleted_at IS NULL
      RETURNING id`;

    await sql`
      DELETE FROM book
      WHERE user_id = ${userId} AND deleted_at < now() - interval '1 day'`;

    return result.length > 0;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to delete book.');
  }
}

// Undo for deleteBook: puts a removed book back where it was. If another book
// has taken its position since, that one and those after it move down one.
export async function restoreBook(id: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');
  const userId = session.user.id;

  try {
    return await sql.begin(async (tx) => {
      const [removed] = await tx<{ order: number }[]>`
        SELECT "order" FROM book
        WHERE id = ${id} AND user_id = ${userId} AND deleted_at IS NOT NULL
        FOR UPDATE`;
      if (!removed) return false;

      await tx`
        UPDATE book SET "order" = "order" + 1
        WHERE user_id = ${userId}
          AND deleted_at IS NULL
          AND "order" >= ${removed.order}
          AND EXISTS (
            SELECT 1 FROM book
            WHERE user_id = ${userId} AND deleted_at IS NULL AND "order" = ${removed.order}
          )`;

      await tx`UPDATE book SET deleted_at = NULL WHERE id = ${id} AND user_id = ${userId}`;
      return true;
    });
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to restore book.');
  }
}

// Saves new positions in one statement. Ids are compared as text, so this
// works whether the id column is a number or a UUID.
export async function updateBooksOrder(books: { id: string; order: number }[]) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    await sql`
      UPDATE book
      SET "order" = moved."order"
      FROM jsonb_to_recordset(${sql.json(books)}) AS moved(id text, "order" int)
      WHERE book.id::text = moved.id
        AND book.user_id = ${session.user.id}
        AND book.deleted_at IS NULL`;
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
