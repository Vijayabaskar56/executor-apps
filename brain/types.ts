export type EntityRow = {
  id: string;
  slug: string;
  type: string;
  name: string;
  aliases: string;
  summary: string;
  body: string;
  status: string;
  created_at: number;
  updated_at: number;
};

export type EpisodeRow = {
  id: string;
  title: string;
  body: string;
  source: string;
  source_ref: string | null;
  agent: string | null;
  project: string | null;
  occurred_at: number;
  created_at: number;
  hash: string | null;
};

export type ClaimRow = {
  id: string;
  entity_id: string | null;
  subject: string;
  kind: string;
  text: string;
  scope: string;
  tags: string;
  confidence: number;
  importance: number;
  status: string;
  valid_from: number | null;
  valid_to: number | null;
  superseded_by: string | null;
  episode_id: string | null;
  quote: string | null;
  agent: string | null;
  project: string | null;
  created_at: number;
  updated_at: number;
  last_used_at: number | null;
  use_count: number;
};

export type LinkRow = {
  id: string;
  from_entity: string;
  relation: string;
  to_entity: string;
  note: string;
  created_at: number;
};

export type TaskRow = {
  id: string;
  title: string;
  detail: string;
  status: string;
  owner: string | null;
  project: string | null;
  due_at: number | null;
  claim_id: string | null;
  created_at: number;
  updated_at: number;
};

export type JournalRow = {
  id: string;
  at: number;
  actor: string | null;
  action: string;
  ref_type: string | null;
  ref_id: string | null;
  detail: string;
};

export type SearchRow = {
  ref_type: string;
  ref_id: string;
  title: string;
  snippet: string;
  score: number;
};

export const ENTITY_COLUMNS =
  "id, slug, type, name, aliases, summary, body, status, created_at, updated_at";
export const EPISODE_COLUMNS =
  "id, title, body, source, source_ref, agent, project, occurred_at, created_at, hash";
export const CLAIM_COLUMNS =
  "id, entity_id, subject, kind, text, scope, tags, confidence, importance, status, valid_from, valid_to, superseded_by, episode_id, quote, agent, project, created_at, updated_at, last_used_at, use_count";
export const LINK_COLUMNS = "id, from_entity, relation, to_entity, note, created_at";
export const TASK_COLUMNS =
  "id, title, detail, status, owner, project, due_at, claim_id, created_at, updated_at";

export const ENTITY_TYPES = ["person", "project", "org", "repo", "tool", "concept"] as const;
export const CLAIM_KINDS = [
  "fact",
  "preference",
  "decision",
  "lesson",
  "commitment",
  "belief",
  "event",
] as const;
export const CLAIM_STATUSES = ["active", "superseded", "withdrawn", "disputed"] as const;
export const TASK_STATUSES = ["open", "doing", "waiting", "done", "dropped"] as const;

export const KIND_WEIGHT: Record<string, number> = {
  preference: 0.45,
  decision: 0.35,
  lesson: 0.35,
  commitment: 0.25,
  fact: 0.15,
  belief: 0.1,
  event: 0.1,
};
