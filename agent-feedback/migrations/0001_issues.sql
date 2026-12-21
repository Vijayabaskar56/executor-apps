-- An issue groups every agent report of the same problem. `id` is the short number agents cite (#12).
CREATE TABLE issues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'triage',
  priority INTEGER,
  tags_json TEXT NOT NULL DEFAULT '[]',
  duplicate_of INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX issues_status ON issues (status, updated_at);

-- One row per `submit`: what the agent was doing, what went wrong, how it got past it, and where it ran.
CREATE TABLE reports (
  id TEXT PRIMARY KEY NOT NULL,
  issue_id INTEGER NOT NULL,
  intent TEXT NOT NULL,
  what_happened TEXT NOT NULL,
  workaround TEXT NOT NULL,
  agent TEXT NOT NULL,
  model TEXT NOT NULL,
  machine TEXT NOT NULL,
  thread_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  thread_title TEXT NOT NULL,
  project TEXT NOT NULL,
  cwd TEXT NOT NULL,
  branch TEXT NOT NULL,
  git_commit TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX reports_issue ON reports (issue_id, created_at);

-- Comments and every change to status, priority, tags or title, so an issue keeps its history.
CREATE TABLE events (
  id TEXT PRIMARY KEY NOT NULL,
  issue_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX events_issue ON events (issue_id, created_at);
