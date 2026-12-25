-- 0001_create_tables — the D1 tables the Worker reads and writes
-- (backend contract: sessions, orders_and_plans, usage_counts,
-- shipsite_contact_messages; plus the analytics table shipsite_events
-- the event kit and trial-task settlement write).
CREATE TABLE IF NOT EXISTS sessions (
  google_id TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS orders_and_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  google_id TEXT NOT NULL,
  stripe_customer_id TEXT,
  tier TEXT NOT NULL,
  billing_period TEXT NOT NULL,
  status TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS usage_counts (
  google_id TEXT NOT NULL,
  period TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (google_id, period)
);
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT,
  sid TEXT
);
