-- Shared brain: evidence-backed entities, claims, episodes, links and open loops.
-- Everything is append-friendly; corrections keep history instead of deleting it.

CREATE TABLE entities (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX entities_type ON entities (type, status);
CREATE INDEX entities_name ON entities (lower(name));

CREATE TABLE episodes (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  source_ref TEXT,
  agent TEXT,
  project TEXT,
  occurred_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  hash TEXT
);
CREATE INDEX episodes_created ON episodes (created_at DESC);
CREATE INDEX episodes_project ON episodes (project, created_at DESC);

CREATE TABLE claims (
  id TEXT PRIMARY KEY NOT NULL,
  entity_id TEXT,
  subject TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'global',
  tags TEXT NOT NULL DEFAULT '[]',
  confidence REAL NOT NULL DEFAULT 0.8,
  importance REAL NOT NULL DEFAULT 0.5,
  status TEXT NOT NULL DEFAULT 'active',
  valid_from INTEGER,
  valid_to INTEGER,
  superseded_by TEXT,
  episode_id TEXT,
  quote TEXT,
  agent TEXT,
  project TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_used_at INTEGER,
  use_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX claims_entity ON claims (entity_id, status, kind);
CREATE INDEX claims_scope ON claims (scope, status, kind);
CREATE INDEX claims_status ON claims (status, updated_at DESC);
CREATE INDEX claims_project ON claims (project, status, updated_at DESC);

CREATE TABLE claim_evidence (
  claim_id TEXT NOT NULL,
  episode_id TEXT NOT NULL,
  quote TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  PRIMARY KEY (claim_id, episode_id)
);
CREATE INDEX claim_evidence_episode ON claim_evidence (episode_id);

CREATE TABLE links (
  id TEXT PRIMARY KEY NOT NULL,
  from_entity TEXT NOT NULL,
  relation TEXT NOT NULL,
  to_entity TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX links_from ON links (from_entity, relation);
CREATE INDEX links_to ON links (to_entity, relation);

CREATE TABLE tasks (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  owner TEXT,
  project TEXT,
  due_at INTEGER,
  claim_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX tasks_status ON tasks (status, due_at, created_at);
CREATE INDEX tasks_project ON tasks (project, status);

CREATE TABLE journal (
  id TEXT PRIMARY KEY NOT NULL,
  at INTEGER NOT NULL,
  actor TEXT,
  action TEXT NOT NULL,
  ref_type TEXT,
  ref_id TEXT,
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX journal_at ON journal (at DESC);

-- Standalone FTS5 index. Rows are kept in sync by the app because the index
-- spans four record types. UNINDEXED columns are stored for filtering.
CREATE VIRTUAL TABLE search_index USING fts5(
  ref_type UNINDEXED,
  ref_id UNINDEXED,
  title,
  body,
  scope UNINDEXED,
  kind UNINDEXED,
  entity_id UNINDEXED,
  tokenize = 'unicode61 remove_diacritics 2'
);
