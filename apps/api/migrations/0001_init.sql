-- URJA 2027 · initial schema (Cloudflare D1 / SQLite).
-- Money is never stored here (payments, if any, live with the payment provider; we keep its reference).
-- Every point a user earns or spends is a row in points_ledger, so totals are auditable and corrections are new rows.

PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id            TEXT PRIMARY KEY,                 -- uuid
  google_sub    TEXT NOT NULL UNIQUE,             -- Google account id (from the verified ID token)
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  avatar_url    TEXT,
  college       TEXT,
  is_thapar     INTEGER NOT NULL DEFAULT 0,       -- 1 when the email is @thapar.edu
  role          TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'volunteer', 'organiser', 'admin')),
  pass_secret   TEXT NOT NULL,                    -- per-user secret mixed into the signed QR pass
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE sports (
  id          TEXT PRIMARY KEY,                   -- 'cricket', 'football', …
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('team', 'individual', 'both')),
  venue       TEXT NOT NULL,
  blurb       TEXT NOT NULL,
  sort        INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE fixtures (
  id           TEXT PRIMARY KEY,
  sport_id     TEXT NOT NULL REFERENCES sports(id),
  stage        TEXT NOT NULL,                     -- 'Semifinal', 'Group round', …
  home         TEXT,
  away         TEXT,
  venue        TEXT NOT NULL,
  starts_at    TEXT NOT NULL,                     -- ISO 8601, server clock decides locking
  status       TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'final', 'cancelled')),
  home_score   INTEGER NOT NULL DEFAULT 0,
  away_score   INTEGER NOT NULL DEFAULT 0,
  stream_url   TEXT,                              -- YouTube / Cloudflare Stream playback URL when live or archived
  predictable  INTEGER NOT NULL DEFAULT 0,
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX fixtures_by_time ON fixtures (starts_at);

CREATE TABLE score_events (                       -- the live timeline (goals, points, wickets …)
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  fixture_id  TEXT NOT NULL REFERENCES fixtures(id),
  side        TEXT CHECK (side IN ('home', 'away')),
  delta       INTEGER NOT NULL DEFAULT 0,
  label       TEXT,                               -- 'Goal', 'Raid point', 'Correction' …
  by_user     TEXT REFERENCES users(id),
  at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX score_events_by_fixture ON score_events (fixture_id, id);

CREATE TABLE registrations (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  sport_id    TEXT NOT NULL REFERENCES sports(id),
  team_name   TEXT,                               -- team entries: captain registers, members listed below
  members     TEXT,                               -- JSON array of { name, email? }
  status      TEXT NOT NULL DEFAULT 'interested' CHECK (status IN ('interested', 'pending_payment', 'confirmed', 'withdrawn')),
  payment_ref TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_id, sport_id)
);

CREATE TABLE predictions (
  user_id     TEXT NOT NULL REFERENCES users(id),
  fixture_id  TEXT NOT NULL REFERENCES fixtures(id),
  winner      TEXT NOT NULL CHECK (winner IN ('home', 'away')),
  margin      TEXT CHECK (margin IN ('1', '2', '3', '4+')),
  locked_at   TEXT,                               -- set by the server at kick-off; picks after that are rejected
  scored      INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, fixture_id)
);

CREATE TABLE points_ledger (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT NOT NULL REFERENCES users(id),
  delta       INTEGER NOT NULL,                   -- + earned, − spent
  reason      TEXT NOT NULL CHECK (reason IN ('winner', 'margin', 'checkin', 'stamp', 'redeem', 'adjustment')),
  ref         TEXT,                               -- fixture id, goodie id, …
  by_user     TEXT REFERENCES users(id),          -- who caused it (organiser/volunteer), null for automatic
  at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_id, reason, ref)                   -- the same award can never be paid twice
);
CREATE INDEX points_by_user ON points_ledger (user_id);

CREATE TABLE stamps (                             -- the four-era stamp card, stamped by a volunteer scan
  user_id     TEXT NOT NULL REFERENCES users(id),
  era         TEXT NOT NULL CHECK (era IN ('aadi', 'virasat', 'udaan', 'vijay')),
  by_user     TEXT REFERENCES users(id),
  at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, era)
);

CREATE TABLE goodies (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  cost        INTEGER NOT NULL DEFAULT 0,         -- in points (0 when unlocked by stamps)
  needs_stamps INTEGER NOT NULL DEFAULT 0,        -- 4 = full card
  stock       INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE redemptions (
  user_id     TEXT NOT NULL REFERENCES users(id),
  goodie_id   TEXT NOT NULL REFERENCES goodies(id),
  by_user     TEXT REFERENCES users(id),
  at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, goodie_id)                -- one of each goodie per person
);

CREATE TABLE messages (                           -- the contact form
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  email       TEXT NOT NULL,
  topic       TEXT NOT NULL,
  body        TEXT NOT NULL,
  handled     INTEGER NOT NULL DEFAULT 0,
  at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
