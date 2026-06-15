-- Durable system of record: identity + skill rating + streaks.
-- The hot path (live games, daily boards) lives in Redis; this is what must
-- survive a Redis flush.
CREATE TABLE IF NOT EXISTS users (
  id           TEXT PRIMARY KEY,           -- device id today; phone-linked later
  display_name TEXT,
  elo_rating   INTEGER NOT NULL DEFAULT 1200,
  streak       INTEGER NOT NULL DEFAULT 0,
  last_played  TEXT,                       -- IST day key, e.g. '2026-06-15'
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS users_elo_idx ON users (elo_rating DESC);
