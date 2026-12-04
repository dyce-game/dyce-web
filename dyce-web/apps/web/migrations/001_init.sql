-- Dyce AR — initial schema
-- Run via: psql "$DATABASE_URL" -f migrations/001_init.sql

CREATE TABLE IF NOT EXISTS venues (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        TEXT UNIQUE NOT NULL,
  name        TEXT NOT NULL,
  type        TEXT NOT NULL,
  games       TEXT[] NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS spots (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id    UUID NOT NULL REFERENCES venues(id),
  slug        TEXT NOT NULL,
  label       TEXT NOT NULL,
  UNIQUE(venue_id, slug)
);

CREATE TABLE IF NOT EXISTS scores (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id    UUID NOT NULL REFERENCES venues(id),
  spot_id     UUID REFERENCES spots(id),
  game        TEXT NOT NULL,
  score       INTEGER NOT NULL,
  device_id   TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scores_venue_game_created ON scores (venue_id, game, created_at);

CREATE TABLE IF NOT EXISTS waitlist (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact      TEXT NOT NULL,
  contact_type TEXT NOT NULL,
  venue_id     UUID REFERENCES venues(id),
  spot_id      UUID REFERENCES spots(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
