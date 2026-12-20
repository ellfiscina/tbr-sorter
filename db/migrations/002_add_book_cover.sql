-- Stores the cover URL found by the ISBN lookup, so covers are no longer
-- looked up on every page load. Run after 001_add_book_details.sql.

ALTER TABLE book
  ADD COLUMN IF NOT EXISTS cover text;

-- Books already looked up have no cover yet: clear their lookup marker so the
-- next page load looks them up again and saves the cover.
UPDATE book
SET details_fetched_at = NULL
WHERE cover IS NULL AND isbn IS NOT NULL;
