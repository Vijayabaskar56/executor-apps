import type { SqlReader } from "apps";
import {
  CLAIM_COLUMNS,
  CLAIM_KINDS,
  CLAIM_STATUSES,
  ENTITY_COLUMNS,
  ENTITY_TYPES,
  EPISODE_COLUMNS,
  KIND_WEIGHT,
  TASK_COLUMNS,
  TASK_STATUSES,
  type ClaimRow,
  type EntityRow,
  type EpisodeRow,
  type LinkRow,
  type SearchRow,
  type TaskRow,
} from "./types.js";

export function iso(ms: number): string;
export function iso(ms: number | null): string | null;
export function iso(ms: number | null): string | null {
  return ms == null ? null : new Date(ms).toISOString();
}

export const clip = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text;

export function parseList(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function slugify(input: string): string {
  const slug = input
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "entity";
}

export function parseDate(value: string | undefined, field: string): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw new Error(`${field} must be an ISO 8601 date or datetime`);
  return ms;
}

export function assertOneOf<T extends string>(value: string, allowed: readonly T[], field: string): T {
  if (!(allowed as readonly string[]).includes(value)) {
    throw new Error(`${field} must be one of: ${allowed.join(", ")}`);
  }
  return value as T;
}

export function ftQuery(text: string): string {
  const tokens = text
    .toLowerCase()
    .normalize("NFKD")
    .match(/[\p{L}\p{N}]+/gu);
  const unique = [...new Set((tokens ?? []).filter((t) => t.length > 1))].slice(0, 12);
  return unique.map((t) => `"${t.replace(/"/g, "")}"*`).join(" OR ");
}

export function journal(
  sql: SqlReader,
  action: string,
  opts: { actor?: string | null; refType?: string | null; refId?: string | null; detail?: unknown } = {},
): void {
  sql.exec(
    "INSERT INTO journal (id, at, actor, action, ref_type, ref_id, detail) VALUES (?, ?, ?, ?, ?, ?, ?)",
    crypto.randomUUID(),
    Date.now(),
    opts.actor ?? null,
    action,
    opts.refType ?? null,
    opts.refId ?? null,
    clip(JSON.stringify(opts.detail ?? {}), 8000),
  );
}

export function deindex(sql: SqlReader, refType: string, refId: string): void {
  sql.exec("DELETE FROM search_index WHERE ref_type = ? AND ref_id = ?", refType, refId);
}

export function indexEntity(sql: SqlReader, entity: EntityRow): void {
  deindex(sql, "entity", entity.id);
  const body = [entity.summary, parseList(entity.aliases).join(", "), entity.body].filter(Boolean).join("\n");
  sql.exec(
    "INSERT INTO search_index (ref_type, ref_id, title, body, scope, kind, entity_id) VALUES ('entity', ?, ?, ?, 'global', ?, ?)",
    entity.id,
    entity.name,
    clip(body, 100_000),
    entity.type,
    entity.id,
  );
}

export function indexClaim(sql: SqlReader, claim: ClaimRow): void {
  deindex(sql, "claim", claim.id);
  const title = clip(claim.text, 400);
  const body = clip([claim.subject, parseList(claim.tags).join(", "), claim.quote].filter(Boolean).join("\n"), 50_000);
  sql.exec(
    "INSERT INTO search_index (ref_type, ref_id, title, body, scope, kind, entity_id) VALUES ('claim', ?, ?, ?, ?, ?, ?)",
    claim.id,
    title,
    body,
    claim.scope,
    claim.kind,
    claim.entity_id ?? "",
  );
}

export function indexEpisode(sql: SqlReader, episode: EpisodeRow): void {
  deindex(sql, "episode", episode.id);
  const body = [episode.project, episode.agent, episode.source, episode.body].filter(Boolean).join("\n");
  sql.exec(
    "INSERT INTO search_index (ref_type, ref_id, title, body, scope, kind, entity_id) VALUES ('episode', ?, ?, ?, 'global', 'episode', '')",
    episode.id,
    episode.title,
    clip(body, 200_000),
  );
}

export function indexTask(sql: SqlReader, task: TaskRow): void {
  deindex(sql, "task", task.id);
  const body = [task.detail, task.project, task.owner].filter(Boolean).join("\n");
  sql.exec(
    "INSERT INTO search_index (ref_type, ref_id, title, body, scope, kind, entity_id) VALUES ('task', ?, ?, ?, ?, 'task', '')",
    task.id,
    task.title,
    clip(body, 50_000),
    task.project ? `project:${slugify(task.project)}` : "global",
  );
}

export function getEntityById(sql: SqlReader, id: string): EntityRow | null {
  return (
    sql
      .exec<EntityRow>(`SELECT ${ENTITY_COLUMNS} FROM entities WHERE id = ? LIMIT 1`, id)
      .toArray()[0] ?? null
  );
}

export function findEntity(sql: SqlReader, ref: string): EntityRow | null {
  const key = ref.trim();
  if (!key) return null;
  const direct = sql
    .exec<EntityRow>(
      `SELECT ${ENTITY_COLUMNS} FROM entities WHERE id = ? OR slug = lower(?) OR lower(name) = lower(?) LIMIT 1`,
      key,
      key,
      key,
    )
    .toArray()[0];
  if (direct) return direct;
  const wanted = key.toLowerCase();
  const all = sql.exec<EntityRow>(`SELECT ${ENTITY_COLUMNS} FROM entities`).toArray();
  return all.find((e) => parseList(e.aliases).some((a) => a.toLowerCase() === wanted)) ?? null;
}

export function ensureEntity(
  sql: SqlReader,
  name: string,
  type: string = "concept",
  aliases: string[] = [],
  actor?: string,
): EntityRow {
  const cleanName = name.trim();
  if (!cleanName) throw new Error("Entity name cannot be empty");
  if (cleanName.length > 200) throw new Error("Entity name must be under 200 characters");
  const entityType = assertOneOf(type, ENTITY_TYPES, "entityType");
  const existing = findEntity(sql, cleanName);
  if (existing) {
    if (existing.name.toLowerCase() !== cleanName.toLowerCase()) {
      const current = parseList(existing.aliases);
      if (!current.some((a) => a.toLowerCase() === cleanName.toLowerCase())) {
        current.push(cleanName);
        sql.exec(
          "UPDATE entities SET aliases = ?, updated_at = ? WHERE id = ?",
          JSON.stringify(current.slice(0, 50)),
          Date.now(),
          existing.id,
        );
        const updated = getEntityById(sql, existing.id);
        if (updated) {
          indexEntity(sql, updated);
          return updated;
        }
      }
    }
    return existing;
  }
  const now = Date.now();
  let slug = slugify(cleanName);
  const taken = sql
    .exec<{ n: number }>("SELECT COUNT(*) AS n FROM entities WHERE slug = ?", slug)
    .one().n;
  if (taken > 0) slug = `${slug}-${now.toString(36).slice(-4)}`;
  const row: EntityRow = {
    id: crypto.randomUUID(),
    slug,
    type: entityType,
    name: cleanName,
    aliases: JSON.stringify([...new Set(aliases.map((a) => a.trim()).filter(Boolean))].slice(0, 50)),
    summary: "",
    body: "",
    status: "active",
    created_at: now,
    updated_at: now,
  };
  sql.exec(
    `INSERT INTO entities (${ENTITY_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    row.id,
    row.slug,
    row.type,
    row.name,
    row.aliases,
    row.summary,
    row.body,
    row.status,
    row.created_at,
    row.updated_at,
  );
  indexEntity(sql, row);
  journal(sql, "entity.create", { actor, refType: "entity", refId: row.id, detail: { name: row.name, type: row.type } });
  return row;
}

export function claimValues(c: ClaimRow): Array<string | number | null> {
  return [
    c.id, c.entity_id, c.subject, c.kind, c.text, c.scope, c.tags, c.confidence, c.importance,
    c.status, c.valid_from, c.valid_to, c.superseded_by, c.episode_id, c.quote, c.agent, c.project,
    c.created_at, c.updated_at, c.last_used_at, c.use_count,
  ];
}

export function insertClaim(sql: SqlReader, claim: ClaimRow): void {
  const marks = CLAIM_COLUMNS.split(", ").map(() => "?").join(", ");
  sql.exec(`INSERT INTO claims (${CLAIM_COLUMNS}) VALUES (${marks})`, ...claimValues(claim));
  indexClaim(sql, claim);
}

export function episodeValues(e: EpisodeRow): Array<string | number | null> {
  return [e.id, e.title, e.body, e.source, e.source_ref, e.agent, e.project, e.occurred_at, e.created_at, e.hash];
}

export function insertEpisode(sql: SqlReader, episode: EpisodeRow): void {
  const marks = EPISODE_COLUMNS.split(", ").map(() => "?").join(", ");
  sql.exec(`INSERT INTO episodes (${EPISODE_COLUMNS}) VALUES (${marks})`, ...episodeValues(episode));
  indexEpisode(sql, episode);
}

export function taskValues(t: TaskRow): Array<string | number | null> {
  return [t.id, t.title, t.detail, t.status, t.owner, t.project, t.due_at, t.claim_id, t.created_at, t.updated_at];
}

export function insertTask(sql: SqlReader, task: TaskRow): void {
  const marks = TASK_COLUMNS.split(", ").map(() => "?").join(", ");
  sql.exec(`INSERT INTO tasks (${TASK_COLUMNS}) VALUES (${marks})`, ...taskValues(task));
  indexTask(sql, task);
}

export function entityOut(e: EntityRow) {
  return {
    id: e.id,
    slug: e.slug,
    type: e.type,
    name: e.name,
    aliases: parseList(e.aliases),
    summary: e.summary,
    body: e.body,
    status: e.status,
    createdAt: iso(e.created_at),
    updatedAt: iso(e.updated_at),
  };
}

export type EntityRef = { id: string; slug: string; name: string; type: string };

export function claimOut(c: ClaimRow, entity?: EntityRef | null) {
  const validFrom = iso(c.valid_from);
  const validTo = iso(c.valid_to);
  return {
    id: c.id,
    kind: c.kind,
    text: c.text,
    subject: c.subject,
    status: c.status,
    scope: c.scope,
    tags: parseList(c.tags),
    confidence: c.confidence,
    importance: c.importance,
    ...(entity ? { entity } : {}),
    ...(validFrom !== null ? { validFrom } : {}),
    ...(validTo !== null ? { validTo } : {}),
    ...(c.superseded_by !== null ? { supersededBy: c.superseded_by } : {}),
    ...(c.episode_id !== null ? { episodeId: c.episode_id } : {}),
    ...(c.quote !== null ? { quote: c.quote } : {}),
    ...(c.agent !== null ? { agent: c.agent } : {}),
    ...(c.project !== null ? { project: c.project } : {}),
    createdAt: iso(c.created_at),
    updatedAt: iso(c.updated_at),
    useCount: c.use_count,
  };
}

export function episodeOut(e: EpisodeRow) {
  return {
    id: e.id,
    title: e.title,
    body: e.body,
    source: e.source,
    ...(e.source_ref !== null ? { sourceRef: e.source_ref } : {}),
    ...(e.agent !== null ? { agent: e.agent } : {}),
    ...(e.project !== null ? { project: e.project } : {}),
    occurredAt: iso(e.occurred_at),
    createdAt: iso(e.created_at),
  };
}

export function taskOut(t: TaskRow) {
  const dueAt = iso(t.due_at);
  return {
    id: t.id,
    title: t.title,
    detail: t.detail,
    status: t.status,
    ...(t.owner !== null ? { owner: t.owner } : {}),
    ...(t.project !== null ? { project: t.project } : {}),
    ...(dueAt !== null ? { dueAt } : {}),
    ...(t.claim_id !== null ? { claimId: t.claim_id } : {}),
    createdAt: iso(t.created_at),
    updatedAt: iso(t.updated_at),
  };
}

export function entityRefMap(sql: SqlReader): Map<string, EntityRef> {
  const map = new Map<string, EntityRef>();
  for (const e of sql.exec<EntityRow>(`SELECT ${ENTITY_COLUMNS} FROM entities`).toArray()) {
    map.set(e.id, { id: e.id, slug: e.slug, name: e.name, type: e.type });
  }
  return map;
}

export type SearchResult = {
  type: "claim" | "entity" | "episode" | "task";
  id: string;
  title: string;
  snippet: string;
  score: number;
  kind?: string;
  status: string;
  scope?: string;
  entity?: EntityRef;
  updatedAt: string;
};

export function searchBrain(
  sql: SqlReader,
  input: {
    query: string;
    type?: string;
    kind?: string;
    scope?: string;
    entity?: string;
    project?: string;
    status?: string;
    limit: number;
    includeInactive?: boolean;
  },
): SearchResult[] {
  const match = ftQuery(input.query);
  if (!match) return [];
  const wantedEntity = input.entity ? findEntity(sql, input.entity) : null;
  if (input.entity && !wantedEntity) return [];
  const wantedProject = input.project ? slugify(input.project) : null;
  const raw = sql
    .exec<SearchRow>(
      `SELECT ref_type, ref_id, title, snippet(search_index, 3, '', '', '…', 24) AS snippet, bm25(search_index) AS score
       FROM search_index WHERE search_index MATCH ? ORDER BY score LIMIT ?`,
      match,
      Math.min(Math.max(input.limit * 6, 40), 200),
    )
    .toArray();
  const entities = entityRefMap(sql);
  const now = Date.now();
  const results: Array<SearchResult & { rawScore: number }> = [];

  const boost = (updatedAt: number, kind: string | undefined, confidence = 0.6, importance = 0.5) => {
    const ageDays = Math.max(0, (now - updatedAt) / 86_400_000);
    const recency = 0.35 * Math.exp(-ageDays / 60) + 0.1 * Math.exp(-ageDays / 365);
    return (
      recency +
      (KIND_WEIGHT[kind ?? ""] ?? 0.1) +
      confidence * 0.1 +
      importance * 0.15
    );
  };

  for (const row of raw) {
    if (input.type && row.ref_type !== input.type) continue;
    if (input.kind && row.ref_type !== "claim") continue;
    const base = -row.score * 0.6;
    if (row.ref_type === "claim") {
      const c = sql
        .exec<ClaimRow>(`SELECT ${CLAIM_COLUMNS} FROM claims WHERE id = ? LIMIT 1`, row.ref_id)
        .toArray()[0];
      if (!c) continue;
      if (!input.includeInactive && c.status !== "active") continue;
      if (input.status && c.status !== input.status) continue;
      if (input.kind && c.kind !== input.kind) continue;
      if (input.scope && c.scope !== input.scope && c.scope !== "global") continue;
      if (wantedEntity && c.entity_id !== wantedEntity.id) continue;
      if (wantedProject && (c.project ?? "") !== wantedProject) continue;
      const entity = c.entity_id ? (entities.get(c.entity_id) ?? null) : null;
      results.push({
        type: "claim",
        id: c.id,
        title: clip(c.text, 300),
        snippet: row.snippet.trim() || clip(c.quote ?? c.subject, 200),
        score: base + boost(c.updated_at, c.kind, c.confidence, c.importance),
        rawScore: base,
        kind: c.kind,
        status: c.status,
        scope: c.scope,
        ...(entity ? { entity } : {}),
        updatedAt: iso(c.updated_at),
      });
    } else if (row.ref_type === "entity") {
      const e = getEntityById(sql, row.ref_id);
      if (!e) continue;
      if (input.entity && e.id !== wantedEntity?.id) continue;
      if (input.status && e.status !== input.status) continue;
      if (!input.includeInactive && e.status !== "active") continue;
      results.push({
        type: "entity",
        id: e.id,
        title: e.name,
        snippet: clip(e.summary || row.snippet.trim() || e.body, 240),
        score: base + boost(e.updated_at, "fact", 0.8, 0.7),
        rawScore: base,
        kind: e.type,
        status: e.status,
        entity: { id: e.id, slug: e.slug, name: e.name, type: e.type },
        updatedAt: iso(e.updated_at),
      });
    } else if (row.ref_type === "episode") {
      const ep = sql
        .exec<EpisodeRow>(`SELECT ${EPISODE_COLUMNS} FROM episodes WHERE id = ? LIMIT 1`, row.ref_id)
        .toArray()[0];
      if (!ep) continue;
      if (wantedProject && (ep.project ?? "") !== wantedProject) continue;
      if (wantedEntity && (ep.project ?? "") !== wantedEntity.slug) continue;
      results.push({
        type: "episode",
        id: ep.id,
        title: ep.title,
        snippet: clip(row.snippet.trim() || ep.body, 240),
        score: base + boost(ep.occurred_at, "event"),
        rawScore: base,
        status: "active",
        updatedAt: iso(ep.occurred_at),
      });
    } else if (row.ref_type === "task") {
      const t = sql
        .exec<TaskRow>(`SELECT ${TASK_COLUMNS} FROM tasks WHERE id = ? LIMIT 1`, row.ref_id)
        .toArray()[0];
      if (!t) continue;
      if (input.status && t.status !== input.status) continue;
      if (!input.includeInactive && (t.status === "done" || t.status === "dropped")) continue;
      if (wantedProject && (t.project ? slugify(t.project) : "") !== wantedProject) continue;
      if (wantedEntity) continue;
      results.push({
        type: "task",
        id: t.id,
        title: t.title,
        snippet: clip(row.snippet.trim() || t.detail, 240),
        score: base + boost(t.updated_at, "commitment"),
        rawScore: base,
        kind: "task",
        status: t.status,
        scope: t.project ? `project:${slugify(t.project)}` : "global",
        updatedAt: iso(t.updated_at),
      });
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, Math.min(Math.max(input.limit, 1), 50)).map(({ rawScore: _rawScore, ...rest }) => rest);
}

export type ContextLink = {
  id: string;
  direction: "out" | "in";
  relation: string;
  entity: { id: string; slug: string; name: string };
  note: string;
  createdAt: string;
};

export function entityContext(
  sql: SqlReader,
  entity: EntityRow,
  maxChars: number,
): {
  entity: ReturnType<typeof entityOut>;
  claims: ReturnType<typeof claimOut>[];
  preferences: ReturnType<typeof claimOut>[];
  links: ContextLink[];
  episodes: ReturnType<typeof episodeOut>[];
  tasks: ReturnType<typeof taskOut>[];
  text: string;
} {
  const ref: EntityRef = { id: entity.id, slug: entity.slug, name: entity.name, type: entity.type };
  const claims = sql
    .exec<ClaimRow>(
      `SELECT ${CLAIM_COLUMNS} FROM claims
       WHERE entity_id = ? AND status = 'active'
       ORDER BY CASE kind WHEN 'preference' THEN 1 WHEN 'decision' THEN 2 WHEN 'lesson' THEN 3 WHEN 'commitment' THEN 4 ELSE 5 END,
                importance DESC, updated_at DESC LIMIT 60`,
      entity.id,
    )
    .toArray();
  const preferences = sql
    .exec<ClaimRow>(
      `SELECT ${CLAIM_COLUMNS} FROM claims
       WHERE (entity_id IS NULL OR entity_id != ?) AND scope = 'global' AND kind = 'preference' AND status = 'active'
       ORDER BY importance DESC, updated_at DESC LIMIT 10`,
      entity.id,
    )
    .toArray();
  type LinkJoin = LinkRow & { from_name: string | null; from_slug: string | null; to_name: string | null; to_slug: string | null };
  const linkRows = sql
    .exec<LinkJoin>(
      `SELECT l.id, l.from_entity, l.relation, l.to_entity, l.note, l.created_at,
              fe.name AS from_name, fe.slug AS from_slug, te.name AS to_name, te.slug AS to_slug
       FROM links l
       LEFT JOIN entities fe ON fe.id = l.from_entity
       LEFT JOIN entities te ON te.id = l.to_entity
       WHERE l.from_entity = ? OR l.to_entity = ?
       ORDER BY l.created_at DESC LIMIT 40`,
      entity.id,
      entity.id,
    )
    .toArray();
  const links: ContextLink[] = linkRows.map((l) => {
    const out = l.from_entity === entity.id;
    const otherId = out ? l.to_entity : l.from_entity;
    return {
      id: l.id,
      direction: out ? "out" : "in",
      relation: l.relation,
      entity: {
        id: otherId,
        slug: (out ? l.to_slug : l.from_slug) ?? otherId,
        name: (out ? l.to_name : l.from_name) ?? otherId,
      },
      note: l.note,
      createdAt: iso(l.created_at),
    };
  });
  const episodeSel = EPISODE_COLUMNS.split(", ").map((c) => `e.${c}`).join(", ");
  const episodes = sql
    .exec<EpisodeRow>(
      `SELECT DISTINCT ${episodeSel} FROM episodes e
       WHERE e.project = ?
          OR e.id IN (
            SELECT ce.episode_id FROM claim_evidence ce
            JOIN claims c ON c.id = ce.claim_id
            WHERE c.entity_id = ?
          )
       ORDER BY e.occurred_at DESC LIMIT 10`,
      entity.slug,
      entity.id,
    )
    .toArray();
  const tasks = sql
    .exec<TaskRow>(
      `SELECT ${TASK_COLUMNS} FROM tasks
       WHERE status IN ('open', 'doing', 'waiting')
         AND (project = ? OR claim_id IN (SELECT id FROM claims WHERE entity_id = ?))
       ORDER BY due_at IS NULL, due_at, created_at LIMIT 20`,
      entity.slug,
      entity.id,
    )
    .toArray();

  const lines: string[] = [];
  lines.push(`# ${entity.name} (${entity.type})`);
  if (entity.summary) lines.push("", entity.summary);
  if (entity.body) {
    lines.push("", entity.body.trim());
  }
  if (preferences.length) {
    lines.push("", "## Global preferences");
    for (const p of preferences) lines.push(`- [${p.id.slice(0, 8)}] ${p.text}`);
  }
  if (claims.length) {
    lines.push("", "## Saved claims");
    for (const c of claims) {
      const when = c.valid_from ? ` (since ${iso(c.valid_from)?.slice(0, 10)})` : "";
      lines.push(`- [${c.id.slice(0, 8)}] (${c.kind}) ${c.text}${when}`);
    }
  }
  if (links.length) {
    lines.push("", "## Links");
    for (const l of links) {
      const arrow = l.direction === "out" ? `- ${l.relation} -> ${l.entity.name}` : `- ${l.entity.name} -> ${l.relation}`;
      lines.push(l.note ? `${arrow} (${l.note})` : arrow);
    }
  }
  if (tasks.length) {
    lines.push("", "## Open loops");
    for (const t of tasks) {
      lines.push(`- [${t.status}] ${t.title}${t.due_at ? ` (due ${iso(t.due_at)?.slice(0, 10)})` : ""}`);
    }
  }
  if (episodes.length) {
    lines.push("", "## Episodes");
    for (const ep of episodes.slice(0, 6)) {
      lines.push(`- ${iso(ep.occurred_at)?.slice(0, 10)} — ${ep.title}: ${clip(ep.body.replace(/\s+/g, " "), 240)}`);
    }
  }
  return {
    entity: entityOut(entity),
    claims: claims.map((c) => claimOut(c, ref)),
    preferences: preferences.map((p) => claimOut(p, null)),
    links,
    episodes: episodes.map(episodeOut),
    tasks: tasks.map(taskOut),
    text: clip(lines.join("\n"), maxChars),
  };
}

const PATH_NOISE = new Set(["", ".", "~", "home", "users", "work", "src", "repos", "worktrees", ".claude", ".t3", "scratch", "tmp"]);

/** Resolve a project name, slug, alias or working-directory path to an entity, deepest path segment first. */
export function findProject(sql: SqlReader, ref: string): EntityRow | null {
  const key = ref.trim();
  if (!key) return null;
  const direct = findEntity(sql, key);
  if (direct) return direct;
  const segments = key.split(/[\\/]+/).filter((s) => !PATH_NOISE.has(s.toLowerCase()));
  for (const segment of segments.reverse()) {
    const hit = findEntity(sql, segment) ?? findEntity(sql, slugify(segment));
    if (hit && hit.type !== "person") return hit;
  }
  return null;
}

/** Whole-word, case-insensitive match of a lowercase term in lowercase text. */
function mentions(lower: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(lower);
}

export function briefData(
  sql: SqlReader,
  opts: { lane?: string; project?: string; maxChars: number },
): {
  lane?: string;
  project?: ReturnType<typeof entityOut>;
  preferences: ReturnType<typeof claimOut>[];
  projects: ReturnType<typeof entityOut>[];
  decisions: ReturnType<typeof claimOut>[];
  lessons: ReturnType<typeof claimOut>[];
  tasks: ReturnType<typeof taskOut>[];
  text: string;
} {
  const lane = opts.lane?.trim() || undefined;
  const projectRef = opts.project?.trim() || undefined;
  const project = projectRef ? findProject(sql, projectRef) : null;
  const entities = entityRefMap(sql);

  // The project plus its repos (or a repo plus its project), so a repo brief also sees its product's claims.
  // Project-to-project links are left out: related products do not share rules.
  const scoped: EntityRow[] = [];
  if (project) {
    scoped.push(project);
    const linked = sql
      .exec<EntityRow>(
        `SELECT ${ENTITY_COLUMNS} FROM entities
         WHERE type = ? AND id IN (
           SELECT to_entity FROM links WHERE from_entity = ?
           UNION SELECT from_entity FROM links WHERE to_entity = ?)`,
        project.type === "repo" ? "project" : "repo",
        project.id,
        project.id,
      )
      .toArray();
    scoped.push(...linked);
  }
  const ids = scoped.map((e) => e.id);
  const projectScopes = [
    ...new Set(scoped.flatMap((e) => [e.slug, ...parseList(e.aliases).map(slugify)]).map((s) => `project:${s}`)),
  ];
  const names = scoped.flatMap((e) => [e.slug, e.name.toLowerCase(), ...parseList(e.aliases).map((a) => a.toLowerCase())]);
  const marksOf = (n: number) => Array.from({ length: n }, () => "?").join(", ");
  // Claims about this project: tied to one of its entities, or saved under its project scope.
  const aboutProject = project
    ? `(entity_id IN (${marksOf(ids.length)}) OR scope IN (${marksOf(projectScopes.length)}))`
    : "1 = 1";
  const aboutArgs = project ? [...ids, ...projectScopes] : [];

  // Many global preferences carry no entity but name the product they are about; match on those names.
  // Concept names are often plain words, so only their aliases count.
  const termsOf = (e: EntityRow) =>
    [...(e.type === "concept" ? [] : [e.name]), ...parseList(e.aliases)]
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length >= 4);
  const mine = scoped.flatMap(termsOf);
  const otherEntities = project
    ? sql
        .exec<EntityRow>(`SELECT ${ENTITY_COLUMNS} FROM entities WHERE type IN ('project', 'repo', 'org', 'concept')`)
        .toArray()
        .filter((e) => !ids.includes(e.id))
    : [];
  const others = otherEntities.flatMap(termsOf).filter((t) => !mine.includes(t));
  const otherProjectIds = new Set(otherEntities.filter((e) => e.type !== "concept").map((e) => e.id));
  // Keep a shared preference when it is this project's, names this project, or neither belongs to nor
  // names another project or topic (Slack tone, machine limits). Drops other products' UI notes.
  const fits = (p: ClaimRow) => {
    if (!project || ids.includes(p.entity_id ?? "")) return true;
    const lower = p.text.toLowerCase();
    if (mine.some((t) => mentions(lower, t))) return true;
    return !otherProjectIds.has(p.entity_id ?? "") && !others.some((t) => mentions(lower, t));
  };
  const scopes = lane ? ["global", `lane:${slugify(lane)}`] : ["global"];
  const preferences = sql
    .exec<ClaimRow>(
      `SELECT ${CLAIM_COLUMNS} FROM claims
       WHERE status = 'active' AND kind = 'preference'
         AND (scope IN (${marksOf(scopes.length)})${project ? ` OR ${aboutProject}` : ""})
       ORDER BY importance DESC, updated_at DESC LIMIT ${project ? 200 : 30}`,
      ...scopes,
      ...aboutArgs,
    )
    .toArray()
    .filter(fits)
    .slice(0, 30);
  const projects = project
    ? scoped
    : sql
        .exec<EntityRow>(
          `SELECT ${ENTITY_COLUMNS} FROM entities
           WHERE type = 'project' AND status = 'active'
           ORDER BY updated_at DESC LIMIT 12`,
        )
        .toArray();
  const decisions = sql
    .exec<ClaimRow>(
      `SELECT ${CLAIM_COLUMNS} FROM claims
       WHERE status = 'active' AND kind = 'decision' AND ${project ? aboutProject : "created_at >= ?"}
       ORDER BY importance DESC, updated_at DESC LIMIT 15`,
      ...(project ? aboutArgs : [Date.now() - 60 * 86_400_000]),
    )
    .toArray();
  const lessons = sql
    .exec<ClaimRow>(
      `SELECT ${CLAIM_COLUMNS} FROM claims
       WHERE status = 'active' AND kind = 'lesson' AND ${aboutProject}
       ORDER BY updated_at DESC LIMIT ${project ? 20 : 8}`,
      ...aboutArgs,
    )
    .toArray();
  const tasks = sql
    .exec<TaskRow>(
      `SELECT ${TASK_COLUMNS} FROM tasks
       WHERE status IN ('open', 'doing', 'waiting')
         ${project ? `AND (project IS NULL OR lower(project) IN (${marksOf(names.length)}))` : ""}
       ORDER BY due_at IS NULL, due_at, created_at LIMIT 15`,
      ...(project ? names : []),
    )
    .toArray();

  const lines: string[] = [];
  const label = [lane ? `lane: ${lane}` : "", project ? `project: ${project.name}` : ""].filter(Boolean).join(", ");
  lines.push(`# Shared brain brief — ${new Date().toISOString().slice(0, 10)}${label ? ` (${label})` : ""}`);
  if (projectRef && !project) {
    lines.push("", `No Brain entity matches "${projectRef}", so this is the global brief.`);
  }
  if (preferences.length) {
    lines.push("", "## Preferences and rules");
    for (const p of preferences) lines.push(`- ${p.text}`);
  }
  if (projects.length) {
    lines.push("", project ? "## Project" : "## Active projects");
    for (const p of projects) lines.push(`- ${p.name} (${p.slug})${p.summary ? `: ${p.summary}` : ""}`);
  }
  if (tasks.length) {
    lines.push("", "## Open loops");
    for (const t of tasks) {
      const due = t.due_at ? ` (due ${iso(t.due_at)?.slice(0, 10)})` : "";
      const taskProject = t.project ? ` [${t.project}]` : "";
      lines.push(`- [${t.status}] ${t.title}${taskProject}${due}`);
    }
  }
  if (decisions.length) {
    lines.push("", project ? "## Decisions" : "## Recent decisions");
    for (const d of decisions) {
      const entity = d.entity_id ? entities.get(d.entity_id)?.name : null;
      const date = iso(d.created_at)?.slice(0, 10);
      lines.push(`- ${date} — ${d.text}${entity && !project ? ` (${entity})` : ""}`);
    }
  }
  if (lessons.length) {
    lines.push("", "## Lessons");
    for (const l of lessons) lines.push(`- ${l.text}`);
  }
  return {
    ...(lane ? { lane } : {}),
    ...(project ? { project: entityOut(project) } : {}),
    preferences: preferences.map((p) => claimOut(p, null)),
    projects: projects.map(entityOut),
    decisions: decisions.map((d) => claimOut(d, d.entity_id ? (entities.get(d.entity_id) ?? null) : null)),
    lessons: lessons.map((l) => claimOut(l, l.entity_id ? (entities.get(l.entity_id) ?? null) : null)),
    tasks: tasks.map(taskOut),
    text: clip(lines.join("\n"), opts.maxChars),
  };
}

export function entityMarkdown(sql: SqlReader, entity: EntityRow): string {
  const ctx = entityContext(sql, entity, 200_000);
  const lines: string[] = [
    "---",
    `name: ${entity.name}`,
    `type: ${entity.type}`,
    `slug: ${entity.slug}`,
    `updated: ${new Date(entity.updated_at).toISOString()}`,
    `aliases: [${parseList(entity.aliases).map((a) => JSON.stringify(a)).join(", ")}]`,
    "---",
    "",
    `# ${entity.name}`,
    "",
    entity.summary || "",
    "",
    entity.body.trim(),
    "",
  ];
  if (ctx.claims.length) {
    lines.push("## Claims", "");
    for (const c of ctx.claims) {
      lines.push(`- (${c.kind}, ${c.confidence.toFixed(2)}, ${c.status}) ${c.text}${c.quote ? ` — “${c.quote}”` : ""}`);
    }
    lines.push("");
  }
  if (ctx.preferences.length) {
    lines.push("## Shared preferences", "");
    for (const p of ctx.preferences) lines.push(`- ${p.text}`);
    lines.push("");
  }
  if (ctx.links.length) {
    lines.push("## Links", "");
    for (const l of ctx.links) {
      lines.push(
        l.direction === "out"
          ? `- ${l.relation} -> [[${l.entity.slug}]]${l.note ? ` (${l.note})` : ""}`
          : `- [[${l.entity.slug}]] -> ${l.relation}${l.note ? ` (${l.note})` : ""}`,
      );
    }
    lines.push("");
  }
  if (ctx.tasks.length) {
    lines.push("## Open loops", "");
    for (const t of ctx.tasks) lines.push(`- [${t.status}] ${t.title}`);
    lines.push("");
  }
  return lines.join("\n");
}

export { CLAIM_KINDS, CLAIM_STATUSES, ENTITY_TYPES, TASK_STATUSES };
