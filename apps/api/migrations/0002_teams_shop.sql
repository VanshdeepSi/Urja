-- URJA 2027 · real college teams, college standings, the merch shop (points only; nothing here is ever paid for).

PRAGMA foreign_keys = ON;

-- A team is a college's entry in one sport. It comes from a confirmed team registration (the captain's), or is added
-- by an organiser. Fixtures point at teams, so a match shows "PEC Chandigarh vs Thapar A" and its result counts for the
-- colleges in the standings.
CREATE TABLE teams (
  id               TEXT PRIMARY KEY,
  sport_id         TEXT NOT NULL REFERENCES sports(id),
  name             TEXT NOT NULL,
  college          TEXT NOT NULL,
  registration_id  TEXT UNIQUE REFERENCES registrations(id),   -- null when an organiser added it
  status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'withdrawn')),
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX teams_by_sport ON teams (sport_id, status, college);

ALTER TABLE registrations ADD COLUMN college TEXT;               -- the college the entry represents
ALTER TABLE fixtures ADD COLUMN home_team_id TEXT REFERENCES teams(id);
ALTER TABLE fixtures ADD COLUMN away_team_id TEXT REFERENCES teams(id);

-- The shop: goodies gain a blurb, an order, a "sample" flag (shown as Sample until organisers set the real list) and
-- an on/off switch. A redemption is reserved when redeemed in the app and collected when a volunteer hands it over.
ALTER TABLE goodies ADD COLUMN blurb TEXT;
ALTER TABLE goodies ADD COLUMN icon TEXT NOT NULL DEFAULT 'gift';    -- the app's illustration key
ALTER TABLE goodies ADD COLUMN sort INTEGER NOT NULL DEFAULT 0;
ALTER TABLE goodies ADD COLUMN sample INTEGER NOT NULL DEFAULT 0;
ALTER TABLE goodies ADD COLUMN active INTEGER NOT NULL DEFAULT 1;
ALTER TABLE redemptions ADD COLUMN status TEXT NOT NULL DEFAULT 'collected' CHECK (status IN ('reserved', 'collected'));
ALTER TABLE redemptions ADD COLUMN collected_at TEXT;
