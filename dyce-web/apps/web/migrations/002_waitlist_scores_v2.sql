-- Migration 002: align waitlist and scores with API v2 shapes
-- Run via: psql "$DATABASE_URL" -f migrations/002_waitlist_scores_v2.sql

-- Drop and recreate waitlist with email-centric schema
DROP TABLE IF EXISTS waitlist;
CREATE TABLE IF NOT EXISTS waitlist (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email       TEXT UNIQUE NOT NULL,
  name        TEXT,
  venue_slug  TEXT,
  spot_slug   TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS waitlist_venue ON waitlist (venue_slug);

-- Add player_name to scores (API v2 uses player_name, not device_id)
ALTER TABLE scores
  ADD COLUMN IF NOT EXISTS player_name TEXT,
  DROP COLUMN IF EXISTS device_id;

-- spots: rename label -> name for consistency with API
ALTER TABLE spots
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS game TEXT NOT NULL DEFAULT 'all';

-- Back-fill name from label where it already exists
UPDATE spots SET name = label WHERE name IS NULL;
