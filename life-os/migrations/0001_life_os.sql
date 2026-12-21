-- One copy of Personal OS belongs to one person: its data has no user column.

-- Choices made on the Settings page: the timezone, the task app and its lists.
CREATE TABLE setting (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Habits kept by the app itself, for people whose task app has none (Todoist).
CREATE TABLE habit (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  per_week INTEGER NOT NULL DEFAULT 7, -- times a week it asks for; 7 is daily
  sort INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- A done day of an app habit. A row means done; unticking deletes it.
CREATE TABLE habit_checkin (
  habit_id TEXT NOT NULL REFERENCES habit (id),
  day TEXT NOT NULL, -- YYYY-MM-DD in the user's timezone
  PRIMARY KEY (habit_id, day)
);

-- Health records from a phone, one row per record, as sent.
-- `id` is the source's record id, or "<type>@<time>" when it has none, so a resent or edited
-- record replaces the old row.
CREATE TABLE health_record (
  id TEXT PRIMARY KEY NOT NULL,
  source TEXT NOT NULL, -- health_connect or apple_health
  type TEXT NOT NULL, -- steps, sleep, exercise, weight, resting_heart_rate, distance, active_calories
  time TEXT NOT NULL, -- ISO-8601 instant: start of the record (sleep: its end)
  day TEXT NOT NULL, -- YYYY-MM-DD of `time` in the user's timezone when it arrived
  data TEXT NOT NULL, -- the normalised record as JSON (see health.ts)
  deleted INTEGER NOT NULL DEFAULT 0,
  received_at INTEGER NOT NULL
);
CREATE INDEX health_record_type_day ON health_record (type, day);

-- One row per delivery, to show that a phone is still sending.
CREATE TABLE health_delivery (
  source TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  records INTEGER NOT NULL,
  deleted INTEGER NOT NULL,
  types TEXT NOT NULL, -- JSON array of record types; ["test"] for a phone's test delivery
  PRIMARY KEY (source, received_at)
);

-- Body measurements typed in by hand.
CREATE TABLE body_log (
  day TEXT PRIMARY KEY NOT NULL,
  weight_kg REAL,
  sleep_hours REAL,
  resting_hr REAL,
  note TEXT,
  updated_at INTEGER NOT NULL
);
