-- Removing a book marks it instead of deleting it, so Undo can put it back
-- without trusting anything the browser sends. Marked books are left out of
-- the list and deleted for good a day later.
-- Safe to run more than once.

ALTER TABLE book ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
