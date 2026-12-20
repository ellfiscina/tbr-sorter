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

// Looks up books that have an ISBN but no completed lookup yet (added before
// these columns existed, or whose lookup failed) and saves what it finds.
export async function fillMissingDetails(books: Book[]) {
  return Promise.all(
    books.map(async (book) => {
      if (!book.isbn || book.details_fetched_at) return book;

      const details = await getBookDetails(book.isbn);
      if (!details) return book;

      await updateBookDetails(book.id, details);

      return {
        ...book,
        pages: details.pages,
        published_date: details.publishedDate,
        language: details.language,
        cover: details.cover,
        details_fetched_at: new Date(),
      };
    })
  );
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

export async function updateBookDetails(id: string, details: BookDetails) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  try {
    await sql`
      UPDATE book
      SET pages = ${details.pages},
          published_date = ${details.publishedDate},
          language = ${details.language},
          cover = ${details.cover},
          details_fetched_at = now()
      WHERE id = ${id} AND user_id = ${session.user.id}`;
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
