-- Cloudflare D1 schema for online competitions and monthly compes (月例会).
-- Ready for Phase 2 LINE Login integration via users.line_sub.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  line_sub TEXT UNIQUE,
  name TEXT NOT NULL,
  left_handed INTEGER NOT NULL DEFAULT 0,
  prefs_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS competitions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  month_key TEXT UNIQUE,
  title TEXT NOT NULL,
  course INTEGER NOT NULL,
  holes_json TEXT NOT NULL,
  seed INTEGER NOT NULL,
  hid_json TEXT NOT NULL,
  dc_json TEXT NOT NULL,
  np_json TEXT NOT NULL,
  tee INTEGER NOT NULL DEFAULT 1,
  level_mode INTEGER NOT NULL DEFAULT 0,
  best INTEGER NOT NULL DEFAULT 1,
  fill INTEGER NOT NULL DEFAULT 0,
  pub INTEGER NOT NULL DEFAULT 1,
  host_id TEXT,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_comp_ends ON competitions(ends_at DESC);
CREATE INDEX IF NOT EXISTS idx_comp_pub ON competitions(pub, ends_at DESC);

CREATE TABLE IF NOT EXISTS entries (
  comp_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  left_handed INTEGER NOT NULL DEFAULT 0,
  scores_json TEXT NOT NULL,
  gross INTEGER NOT NULL,
  hdcp REAL NOT NULL,
  net REAL NOT NULL,
  dc_json TEXT NOT NULL,
  np_json TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1,
  level INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (comp_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_entries_comp ON entries(comp_id);
