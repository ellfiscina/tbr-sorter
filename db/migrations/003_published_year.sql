-- Keeps only the publication year: replaces the free-text published_date
-- ("Sep 01, 2003", "c1990") with an integer published_year.
-- Run it together with deploying the code that uses published_year.
-- Safe to run more than once.

ALTER TABLE book ADD COLUMN IF NOT EXISTS published_year integer;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'book' AND column_name = 'published_date'
  ) THEN
    -- The first four-digit year not glued to other digits ("c1990" -> 1990).
    -- Dates with no year are left empty.
    UPDATE book
    SET published_year = substring(published_date FROM '(?<![0-9])(1[0-9]{3}|20[0-9]{2})(?![0-9])')::integer
    WHERE published_year IS NULL AND published_date IS NOT NULL;

    ALTER TABLE book DROP COLUMN published_date;
  END IF;
END
$$;
