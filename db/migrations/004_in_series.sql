-- Marks books that are part of a series.
-- Safe to run more than once.

ALTER TABLE book ADD COLUMN IF NOT EXISTS in_series boolean NOT NULL DEFAULT false;
