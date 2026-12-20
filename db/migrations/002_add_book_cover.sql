-- Stores the cover URL found by the ISBN lookup, so covers are no longer
-- looked up on every page load. Run after 001_add_book_details.sql.
-- Safe to run more than once: books are only reset when the column is added.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'book' AND column_name = 'cover'
  ) THEN
    ALTER TABLE book ADD COLUMN cover text;

    -- Books already looked up have no cover yet: clear their lookup marker so
    -- they are looked up again and get their cover.
    UPDATE book
    SET details_fetched_at = NULL
    WHERE isbn IS NOT NULL;
  END IF;
END
$$;
