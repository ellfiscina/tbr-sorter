-- Adds the details fetched by ISBN (Open Library) to each book.
-- Safe to run more than once.

ALTER TABLE book
  ADD COLUMN IF NOT EXISTS pages integer,
  -- Open Library gives free-form dates ("2003", "Sep 2003", "September 1, 2003"),
  -- so this is text rather than date.
  ADD COLUMN IF NOT EXISTS published_date text,
  ADD COLUMN IF NOT EXISTS language text,
  -- Set once a lookup has completed (even if it found nothing), so books are
  -- not looked up again on every visit. Clear it to force a new lookup.
  ADD COLUMN IF NOT EXISTS details_fetched_at timestamptz;
