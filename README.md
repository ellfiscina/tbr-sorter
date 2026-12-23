This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Who can sign in

Set `ALLOWED_EMAILS` to your Google address (or several, separated by commas) to
let only those accounts sign in. Without it, any Google account can.

## Database migrations

SQL migrations live in `db/migrations/` and are run by hand, in order, against the
database in `POSTGRES_URL`:

```bash
psql "$POSTGRES_URL" -f db/migrations/001_add_book_details.sql
```

```bash
psql "$POSTGRES_URL" -f db/migrations/002_add_book_cover.sql
psql "$POSTGRES_URL" -f db/migrations/003_published_year.sql
psql "$POSTGRES_URL" -f db/migrations/004_in_series.sql
psql "$POSTGRES_URL" -f db/migrations/005_soft_delete.sql
```

These add `pages`, `published_year`, `language`, `cover` and `details_fetched_at` to
`book`. New books get these from Open Library when they are added with an ISBN;
existing books are looked up in the background after the next page load and show their details from the load after that.

`005_soft_delete.sql` adds `deleted_at`, which removing a book now sets. Run it before
deploying the code that uses it.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
