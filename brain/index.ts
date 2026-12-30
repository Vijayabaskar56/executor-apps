import {
  array,
  boolean,
  defineApp,
  mutation,
  number,
  object,
  query,
  router,
  string,
  type MutationContext,
  type QueryContext,
  type SqlReader,
} from "apps";
import {
  assertOneOf,
  briefData,
  claimOut,
  clip,
  deindex,
  ensureEntity,
  entityContext,
  entityMarkdown,
  entityOut,
  episodeOut,
  findEntity,
  getEntityById,
  indexClaim,
  indexEntity,
  indexTask,
  insertClaim,
  insertEpisode,
  insertTask,
  iso,
  journal,
  parseDate,
  parseList,
  searchBrain,
  slugify,
  taskOut,
} from "./store.js";
import {
  BriefOutput,
  ContextOutput,
  EntityListOutput,
  SearchOutput,
  StatsOutput,
  TaskListOutput,
} from "./schemas.js";
import {
  CLAIM_COLUMNS,
  CLAIM_KINDS,
  CLAIM_STATUSES,
  ENTITY_COLUMNS,
  ENTITY_TYPES,
  EPISODE_COLUMNS,
  LINK_COLUMNS,
  TASK_COLUMNS,
  TASK_STATUSES,
  type ClaimRow,
  type EntityRow,
  type EpisodeRow,
  type LinkRow,
  type TaskRow,
} from "./types.js";

const brainIcon =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiByeD0iMTQiIGZpbGw9IiM1YjRiZGIiLz48ZyBzdHJva2U9IiNmZmYiIHN0cm9rZS13aWR0aD0iNCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIj48cGF0aCBkPSJNMjAgMjJMNDQgMThNMjAgMjJMMzIgNDRNNDQgMThMMzIgNDRNNDQgMThMNDggNDBNMzIgNDRMNDggNDAiLz48L2c+PGcgZmlsbD0iI2ZmZiI+PGNpcmNsZSBjeD0iMjAiIGN5PSIyMiIgcj0iNiIvPjxjaXJjbGUgY3g9IjQ0IiBjeT0iMTgiIHI9IjUiLz48Y2lyY2xlIGN4PSIzMiIgY3k9IjQ0IiByPSI3Ii8+PGNpcmNsZSBjeD0iNDgiIGN5PSI0MCIgcj0iNCIvPjwvZz48L3N2Zz4K";
const requirements = { icons: [{ src: brainIcon, mimeType: "image/svg+xml" }] };
type QCtx = QueryContext<typeof requirements>;
type MCtx = MutationContext<typeof requirements>;

const MAX_TEXT = 12_000;
const MAX_NOTE = 20_000;
const MAX_BODY = 200_000;
const SEARCH_TYPES = ["claim", "entity", "episode", "task"] as const;

function cleanText(value: string, field: string, max: number): string {
  const text = value.trim();
  if (!text) throw new Error(`${field} cannot be empty`);
  if (text.length > max) throw new Error(`${field} must be at most ${max} characters`);
  return text;
}

function clamp01(value: number, field: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error(`${field} must be between 0 and 1`);
  return value;
}

function clampLimit(value: number, max: number): number {
  if (!Number.isFinite(value)) throw new Error("limit must be a number");
  return Math.min(Math.max(Math.trunc(value), 1), max);
}

const refOf = (e: EntityRow | null) =>
  e ? { id: e.id, slug: e.slug, name: e.name, type: e.type } : null;

function entityRef(sql: SqlReader, id: string | null) {
  if (!id) return null;
  const e = getEntityById(sql, id);
  return e ? refOf(e) : null;
}

function resolveClaim(sql: SqlReader, ref: string): ClaimRow | null {
  const key = ref.trim();
  if (key.length < 4) throw new Error("Pass a full claim id or at least its first 4 characters");
  const exact = sql
    .exec<ClaimRow>(`SELECT ${CLAIM_COLUMNS} FROM claims WHERE id = ? LIMIT 1`, key)
    .toArray()[0];
  if (exact) return exact;
  const rows = sql
    .exec<ClaimRow>(`SELECT ${CLAIM_COLUMNS} FROM claims WHERE id LIKE ? LIMIT 2`, `${key}%`)
    .toArray();
  if (rows.length > 1) throw new Error(`More than one claim id starts with ${key}; use the full id`);
  return rows[0] ?? null;
}

function resolveEpisode(sql: SqlReader, ref: string): EpisodeRow | null {
  const key = ref.trim();
  if (key.length < 4) throw new Error("Pass a full episode id or at least its first 4 characters");
  const exact = sql
    .exec<EpisodeRow>(`SELECT ${EPISODE_COLUMNS} FROM episodes WHERE id = ? LIMIT 1`, key)
    .toArray()[0];
  if (exact) return exact;
  const rows = sql
    .exec<EpisodeRow>(`SELECT ${EPISODE_COLUMNS} FROM episodes WHERE id LIKE ? LIMIT 2`, `${key}%`)
    .toArray();
  if (rows.length > 1) throw new Error(`More than one episode id starts with ${key}; use the full id`);
  return rows[0] ?? null;
}

function resolveTask(sql: SqlReader, ref: string): TaskRow | null {
  const key = ref.trim();
  if (key.length < 4) throw new Error("Pass a full task id or at least its first 4 characters");
  const exact = sql
    .exec<TaskRow>(`SELECT ${TASK_COLUMNS} FROM tasks WHERE id = ? LIMIT 1`, key)
    .toArray()[0];
  if (exact) return exact;
  const rows = sql
    .exec<TaskRow>(`SELECT ${TASK_COLUMNS} FROM tasks WHERE id LIKE ? LIMIT 2`, `${key}%`)
    .toArray();
  if (rows.length > 1) throw new Error(`More than one task id starts with ${key}; use the full id`);
  return rows[0] ?? null;
}

export const remember = mutation(
  {
    description:
      "Save anything worth reusing in later sessions or by another agent: decisions and why, preferences, lessons, commitments, or durable facts. Writes an evidence episode plus one claim per fact. Call at the end of a task, or when the user says 'remember'. Never store secrets, tokens, passwords, OTPs or raw private chat.",
    input: object({
      text: string({
        description:
          "A self-contained statement: one fact per sentence, with full names, repos and dates instead of pronouns or 'this'.",
      }),
      kind: string({
        description: `One of: ${CLAIM_KINDS.join(", ")}. Use preference for standing rules, decision for a chosen path, lesson for a reusable fix, commitment for an open promise.`,
      }).default("fact"),
      entity: string({
        description: "Person, project, org, repo, tool or concept this is about (name, slug or alias). Created when missing.",
      }).optional(),
      entityType: string({ description: `If creating the entity: ${ENTITY_TYPES.join(", ")}` }).default("concept"),
      scope: string({
        description: "Where the claim applies, e.g. global, lane:coder, lane:marketing, project:recollect. Defaults to project:<project> or global.",
      }).optional(),
      project: string({ description: "Project slug this concerns, if any." }).optional(),
      agent: string({ description: "Which agent saved this, e.g. claude-code, codex, opencode." }).optional(),
      source: string({ description: "Where this came from: agent, session, url, meeting, email, note, import." }).default("agent"),
      sourceRef: string({ description: "Session id, URL, file path or other reference." }).optional(),
      title: string({ description: "Short title for the evidence episode. Defaults from the text." }).optional(),
      quote: string({ description: "Short verbatim evidence from the source. Defaults to the text itself." }).optional(),
      confidence: number({ description: "0 to 1; how sure the source is. Default 0.8." }).default(0.8),
      importance: number({ description: "0 to 1; how important for recall. Default 0.5." }).default(0.5),
      occurredAt: string({ description: "When it happened or was decided, ISO 8601. Defaults to now." }).optional(),
      facts: array(string()).default([]),
    }),
  },
  async (ctx: MCtx, input) => {
    const kind = assertOneOf(input.kind.trim().toLowerCase(), CLAIM_KINDS, "kind");
    const text = cleanText(input.text, "text", MAX_TEXT);
    const extraFacts = input.facts.slice(0, 20).map((f, i) => cleanText(f, `facts[${i}]`, MAX_TEXT));
    const confidence = clamp01(input.confidence, "confidence");
    const importance = clamp01(input.importance, "importance");
    const occurredAt = parseDate(input.occurredAt, "occurredAt") ?? Date.now();
    const project = input.project?.trim() ? slugify(input.project) : null;
    const scope = input.scope?.trim()
      ? clip(input.scope.trim(), 120)
      : project
        ? `project:${project}`
        : "global";
    const agent = input.agent?.trim() ? clip(input.agent.trim(), 80) : null;
    const source = clip(input.source.trim() || "agent", 80);
    const sourceRef = input.sourceRef?.trim() ? clip(input.sourceRef.trim(), 500) : null;
    const quote = clip(input.quote?.trim() || text, 4000);

    return ctx.sql.transaction((tx) => {
      const entity = input.entity?.trim() ? ensureEntity(tx, input.entity, input.entityType, [], agent ?? undefined) : null;
      const ref = refOf(entity);

      const duplicate = tx
        .exec<ClaimRow>(
          `SELECT ${CLAIM_COLUMNS} FROM claims
           WHERE status = 'active' AND kind = ? AND lower(text) = lower(?)
             AND ((entity_id IS NULL AND ? IS NULL) OR entity_id = ?)
             AND created_at >= ? ORDER BY created_at DESC LIMIT 1`,
          kind,
          text,
          entity?.id ?? null,
          entity?.id ?? null,
          Date.now() - 7 * 86_400_000,
        )
        .toArray()[0];
      if (duplicate) {
        const claim = claimOut(duplicate, ref);
        journal(tx, "remember.dedupe", { actor: agent, refType: "claim", refId: duplicate.id, detail: { kind } });
        return {
          deduped: true,
          episode: null,
          entity: entity ? entityOut(entity) : null,
          claims: [claim],
          text: `Already saved as claim ${duplicate.id}.`,
        };
      }

      const now = Date.now();
      const episode: EpisodeRow = {
        id: crypto.randomUUID(),
        title: clip(input.title?.trim() || `${kind}: ${clip(text, 140)}`, 200),
        body: text,
        source,
        source_ref: sourceRef,
        agent,
        project,
        occurred_at: occurredAt,
        created_at: now,
        hash: null,
      };
      insertEpisode(tx, episode);

      const makeClaim = (claimText: string, claimQuote: string): ClaimRow => {
        const claim: ClaimRow = {
          id: crypto.randomUUID(),
          entity_id: entity?.id ?? null,
          subject: entity?.name ?? "",
          kind,
          text: claimText,
          scope,
          tags: "[]",
          confidence,
          importance,
          status: "active",
          valid_from: occurredAt,
          valid_to: null,
          superseded_by: null,
          episode_id: episode.id,
          quote: clip(claimQuote, 4000),
          agent,
          project,
          created_at: now,
          updated_at: now,
          last_used_at: null,
          use_count: 0,
        };
        insertClaim(tx, claim);
        tx.exec(
          "INSERT OR IGNORE INTO claim_evidence (claim_id, episode_id, quote, created_at) VALUES (?, ?, ?, ?)",
          claim.id,
          episode.id,
          clip(claimQuote, 4000),
          now,
        );
        journal(tx, "claim.create", {
          actor: agent,
          refType: "claim",
          refId: claim.id,
          detail: { kind, entity: entity?.slug ?? null, episodeId: episode.id },
        });
        return claim;
      };

      const claims = [makeClaim(text, quote), ...extraFacts.map((fact) => makeClaim(fact, fact))];
      journal(tx, "remember", {
        actor: agent,
        refType: "episode",
        refId: episode.id,
        detail: { kind, scope, entity: entity?.slug ?? null, claimIds: claims.map((c) => c.id) },
      });
      return {
        deduped: false,
        episode: episodeOut(episode),
        entity: entity ? entityOut(entity) : null,
        claims: claims.map((c) => claimOut(c, ref)),
        text: `Saved ${claims.length} ${kind} claim${claims.length === 1 ? "" : "s"}${entity ? ` for ${entity.name}` : ""} under ${scope}.`,
      };
    });
  },
);

export const upsertEntity = mutation(
  {
    description:
      "Create or update a page for a person, project, org, repo, tool or concept: summary, aliases and long-form markdown body. Use this for durable profile/context; use remember for individual facts.",
    input: object({
      name: string({ description: "Canonical name, or an existing slug/alias to update." }),
      type: string({ description: `On create: ${ENTITY_TYPES.join(", ")}.` }).optional(),
      aliases: array(string()).default([]),
      summary: string({ description: "One or two sentences a stranger can use cold." }).optional(),
      body: string({ description: "Markdown details, background and links." }).optional(),
      append: boolean({ description: "Append body instead of replacing it. Default false." }).default(false),
      status: string({ description: "active or archived." }).optional(),
      agent: string().optional(),
    }),
  },
  async (ctx: MCtx, input) => {
    const name = cleanText(input.name, "name", 200);
    const type = input.type ? assertOneOf(input.type.trim().toLowerCase(), ENTITY_TYPES, "type") : null;
    const status = input.status ? assertOneOf(input.status.trim().toLowerCase(), ["active", "archived"] as const, "status") : null;
    const extraAliases = input.aliases.map((a) => a.trim()).filter(Boolean).slice(0, 50);
    const agent = input.agent?.trim() || null;
    if (input.summary !== undefined && input.summary.length > 4000) throw new Error("summary must be at most 4000 characters");
    if (input.body !== undefined && input.body.length > MAX_BODY) throw new Error(`body must be at most ${MAX_BODY} characters`);

    return ctx.sql.transaction((tx) => {
      let entity = findEntity(tx, name);
      if (!entity) {
        entity = ensureEntity(tx, name, type ?? "concept", extraAliases, agent ?? undefined);
      }
      const current = getEntityById(tx, entity.id);
      if (!current) throw new Error("Entity disappeared");
      const aliases = [...new Set([...parseList(current.aliases), ...extraAliases])].slice(0, 50);
      const body =
        input.body === undefined
          ? current.body
          : input.append
            ? [current.body.trim(), input.body.trim()].filter(Boolean).join("\n\n")
            : input.body.trim();
      if (body.length > MAX_BODY) throw new Error(`body would exceed ${MAX_BODY} characters; split it into another entity or claims`);
      const next: EntityRow = {
        ...current,
        type: type ?? current.type,
        aliases: JSON.stringify(aliases),
        summary: input.summary === undefined ? current.summary : input.summary.trim(),
        body,
        status: status ?? current.status,
        updated_at: Date.now(),
      };
      tx.exec(
        "UPDATE entities SET type = ?, aliases = ?, summary = ?, body = ?, status = ?, updated_at = ? WHERE id = ?",
        next.type,
        next.aliases,
        next.summary,
        next.body,
        next.status,
        next.updated_at,
        next.id,
      );
      indexEntity(tx, next);
      journal(tx, "entity.upsert", { actor: agent, refType: "entity", refId: next.id, detail: { name: next.name, type: next.type } });
      return entityOut(next);
    });
  },
);

export const link = mutation(
  {
    description:
      "Create a typed relationship between two existing entities, such as owns, works-on, part-of, uses, depends-on or same-as. Both entities must exist; create them with upsertEntity first. Calling it again with the same from, relation and to returns the existing link.",
    input: object({
      from: string({ description: "Source entity name, slug or id." }),
      relation: string({ description: "Relationship verb or label, e.g. works-on, owns, part-of." }),
      to: string({ description: "Target entity name, slug or id." }),
      note: string().default(""),
      agent: string().optional(),
    }),
  },
  async (ctx: MCtx, input) => {
    const relation = cleanText(input.relation, "relation", 60).toLowerCase().replace(/[\s_]+/g, "-");
    const note = clip(input.note.trim(), 2000);
    const agent = input.agent?.trim() || null;
    return ctx.sql.transaction((tx) => {
      const from = findEntity(tx, input.from);
      if (!from) throw new Error(`Entity not found: "${input.from}". Create it first with upsertEntity.`);
      const to = findEntity(tx, input.to);
      if (!to) throw new Error(`Entity not found: "${input.to}". Create it first with upsertEntity.`);
      const existing = tx
        .exec<LinkRow>(
          `SELECT ${LINK_COLUMNS} FROM links WHERE from_entity = ? AND relation = ? AND to_entity = ? LIMIT 1`,
          from.id,
          relation,
          to.id,
        )
        .toArray()[0];
      if (existing) {
        return {
          id: existing.id,
          from: refOf(from),
          relation: existing.relation,
          to: refOf(to),
          note: existing.note,
          createdAt: iso(existing.created_at),
        };
      }
      const id = crypto.randomUUID();
      const now = Date.now();
      tx.exec(
        "INSERT OR IGNORE INTO links (id, from_entity, relation, to_entity, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        id,
        from.id,
        relation,
        to.id,
        note,
        now,
      );
      const row = tx
        .exec<LinkRow>(
          `SELECT ${LINK_COLUMNS} FROM links WHERE from_entity = ? AND relation = ? AND to_entity = ? LIMIT 1`,
          from.id,
          relation,
          to.id,
        )
        .one();
      if (row.id === id) {
        journal(tx, "link.create", {
          actor: agent,
          refType: "link",
          refId: id,
          detail: { from: from.slug, relation, to: to.slug },
        });
      }
      return {
        id: row.id,
        from: refOf(from),
        relation: row.relation,
        to: refOf(to),
        note: row.note,
        createdAt: iso(row.created_at),
      };
    });
  },
);

export const note = mutation(
  {
    description:
      "Append (or replace) the long-form markdown body of an existing entity page. Use for background, timelines and docs; use remember for facts, decisions, preferences and lessons.",
    input: object({
      entity: string({ description: "Entity name, slug or id." }),
      text: string({ description: "Markdown to append or set." }),
      append: boolean().default(true),
      agent: string().optional(),
    }),
  },
  async (ctx: MCtx, input) => {
    const text = cleanText(input.text, "text", MAX_NOTE);
    const agent = input.agent?.trim() || null;
    return ctx.sql.transaction((tx) => {
      const entity = findEntity(tx, input.entity);
      if (!entity) throw new Error(`Entity not found: "${input.entity}". Create it with upsertEntity first.`);
      const body = input.append ? [entity.body.trim(), text].filter(Boolean).join("\n\n") : text;
      if (body.length > MAX_BODY) throw new Error(`body would exceed ${MAX_BODY} characters; split it across entities or claims`);
      const next: EntityRow = { ...entity, body, updated_at: Date.now() };
      tx.exec("UPDATE entities SET body = ?, updated_at = ? WHERE id = ?", next.body, next.updated_at, next.id);
      indexEntity(tx, next);
      journal(tx, "entity.note", { actor: agent, refType: "entity", refId: next.id, detail: { length: text.length } });
      return entityOut(next);
    });
  },
);

export const search = query(
  {
    description:
      "Keyword search (SQLite FTS5) across claims, entity pages, episodes and tasks. Filters narrow by type, kind, scope, entity, project or status. Use context for one entity and brief for session-start rules.",
    input: object({
      query: string({ description: "Words, names or identifiers to look for." }),
      type: string({ description: "Optional: claim, entity, episode or task." }).optional(),
      kind: string({ description: `Optional claim kind: ${CLAIM_KINDS.join(", ")}.` }).optional(),
      scope: string({ description: "Optional scope, e.g. global, lane:coder, project:recollect. Global claims always match." }).optional(),
      entity: string({ description: "Optional entity name, slug or id to restrict claims (and entity hits)." }).optional(),
      project: string({ description: "Optional project slug." }).optional(),
      status: string({ description: "Optional status filter." }).optional(),
      includeInactive: boolean({ description: "Include superseded, withdrawn, done and dropped records." }).default(false),
      limit: number().default(10),
    }),
    output: SearchOutput,
  },
  async (ctx: QCtx, input) => {
    const text = cleanText(input.query, "query", 500);
    const type = input.type ? assertOneOf(input.type.trim().toLowerCase(), SEARCH_TYPES, "type") : undefined;
    const kind = input.kind ? assertOneOf(input.kind.trim().toLowerCase(), CLAIM_KINDS, "kind") : undefined;
    const results = searchBrain(ctx.sql, {
      query: text,
      type,
      kind,
      scope: input.scope?.trim() || undefined,
      entity: input.entity?.trim() || undefined,
      project: input.project?.trim() || undefined,
      status: input.status?.trim() || undefined,
      includeInactive: input.includeInactive,
      limit: clampLimit(input.limit, 50),
    });
    return { query: text, results };
  },
);

export const context = query(
  {
    description:
      "Load the context pack for one entity (person, project, org, tool, repo): its page, active claims, global preferences, links, open loops and recent evidence episodes. Use before answering about it.",
    input: object({
      entity: string({ description: "Entity name, slug or id." }),
      maxChars: number({ description: "Maximum characters of the text pack. Default 6000." }).default(6000),
    }),
    output: ContextOutput,
  },
  async (ctx: QCtx, input) => {
    const entity = findEntity(ctx.sql, input.entity);
    if (!entity) throw new Error(`Entity not found: "${input.entity}". Search first, or create it with upsertEntity.`);
    return entityContext(ctx.sql, entity, Math.min(Math.max(Math.trunc(input.maxChars), 500), 20000));
  },
);

export const brief = query(
  {
    description:
      "Compact session-start brief: shared preferences and rules, open loops, decisions and lessons. Pass project (a name, slug, alias or the working directory) to get that project's decisions, lessons and preferences instead of the global recent list; unrelated pinned preferences are left out. Pass lane to include lane-specific preferences. Read the text field.",
    input: object({
      project: string({ description: "Project name, slug, alias or working-directory path, e.g. ~/code/my-app. Scopes the brief to it and its linked repos." }).optional(),
      lane: string({ description: "Optional lane, e.g. coder, marketing, content. Includes lane:<lane> preferences." }).optional(),
      maxChars: number({ description: "Maximum characters. Default 5000." }).default(5000),
    }),
    output: BriefOutput,
  },
  async (ctx: QCtx, input) =>
    briefData(ctx.sql, {
      lane: input.lane?.trim() || undefined,
      project: input.project?.trim() || undefined,
      maxChars: Math.min(Math.max(Math.trunc(input.maxChars), 500), 20000),
    }),
);

export const correct = mutation(
  {
    description:
      "Correct the record without erasing history. action=supersede (default) keeps the old claim as superseded and saves new text as its replacement; update edits text in place; withdraw retires a wrong claim. Use instead of saving a contradiction.",
    input: object({
      claim: string({ description: "Claim id, or at least its first 4 characters." }),
      action: string({ description: "supersede, update or withdraw." }).default("supersede"),
      text: string({ description: "New claim text for supersede or update." }).optional(),
      confidence: number({ description: "Optional new 0 to 1 confidence." }).optional(),
      reason: string({ description: "Why it changed." }).default(""),
      agent: string().optional(),
    }),
  },
  async (ctx: MCtx, input) => {
    const action = assertOneOf(input.action.trim().toLowerCase(), ["supersede", "update", "withdraw"] as const, "action");
    const agent = input.agent?.trim() || null;
    const reason = clip(input.reason.trim(), 1000);
    const newText = action === "withdraw" ? null : cleanText(input.text ?? "", "text", MAX_TEXT);
    const confidence = input.confidence === undefined ? null : clamp01(input.confidence, "confidence");
    return ctx.sql.transaction((tx) => {
      const old = resolveClaim(tx, input.claim);
      if (!old) throw new Error(`Claim not found: "${input.claim}"`);
      const ref = entityRef(tx, old.entity_id);
      const now = Date.now();
      if (action === "withdraw") {
        const withdrawn: ClaimRow = {
          ...old,
          status: "withdrawn",
          valid_to: old.valid_to ?? now,
          updated_at: now,
        };
        tx.exec("UPDATE claims SET status = ?, valid_to = ?, updated_at = ? WHERE id = ?", withdrawn.status, withdrawn.valid_to, now, old.id);
        indexClaim(tx, withdrawn);
        journal(tx, "claim.withdraw", { actor: agent, refType: "claim", refId: old.id, detail: { reason } });
        return { action, previous: claimOut(old, ref), claim: claimOut(withdrawn, ref), text: `Withdrew claim ${old.id}.` };
      }
      if (action === "update") {
        const updated: ClaimRow = {
          ...old,
          text: newText ?? old.text,
          confidence: confidence ?? old.confidence,
          updated_at: now,
        };
        tx.exec("UPDATE claims SET text = ?, confidence = ?, updated_at = ? WHERE id = ?", updated.text, updated.confidence, now, old.id);
        indexClaim(tx, updated);
        journal(tx, "claim.update", {
          actor: agent,
          refType: "claim",
          refId: old.id,
          detail: { reason, oldText: old.text, newText: updated.text },
        });
        return { action, previous: claimOut(old, ref), claim: claimOut(updated, ref), text: `Updated claim ${old.id}.` };
      }
      const replacement: ClaimRow = {
        ...old,
        id: crypto.randomUUID(),
        text: newText ?? old.text,
        confidence: confidence ?? old.confidence,
        status: "active",
        valid_from: now,
        valid_to: null,
        superseded_by: null,
        created_at: now,
        updated_at: now,
        last_used_at: null,
        use_count: 0,
      };
      const superseded: ClaimRow = {
        ...old,
        status: "superseded",
        valid_to: now,
        superseded_by: replacement.id,
        updated_at: now,
      };
      tx.exec(
        "UPDATE claims SET status = ?, valid_to = ?, superseded_by = ?, updated_at = ? WHERE id = ?",
        superseded.status,
        superseded.valid_to,
        replacement.id,
        now,
        old.id,
      );
      indexClaim(tx, superseded);
      insertClaim(tx, replacement);
      tx.exec(
        "INSERT OR IGNORE INTO claim_evidence (claim_id, episode_id, quote, created_at) SELECT ?, episode_id, quote, ? FROM claim_evidence WHERE claim_id = ?",
        replacement.id,
        now,
        old.id,
      );
      journal(tx, "claim.supersede", {
        actor: agent,
        refType: "claim",
        refId: old.id,
        detail: { replacement: replacement.id, reason, oldText: old.text, newText: replacement.text },
      });
      return {
        action,
        previous: claimOut(superseded, ref),
        claim: claimOut(replacement, ref),
        text: `Superseded claim ${old.id} with ${replacement.id}.`,
      };
    });
  },
);

export const forget = mutation(
  {
    description:
      "Retire or purge one record. Claims and tasks are withdrawn/dropped by default and only deleted with hard=true. Episodes are append-only evidence and require hard=true. Journal entries are kept.",
    input: object({
      type: string({ description: "claim, episode or task." }),
      id: string({ description: "Record id, or its first 4+ characters." }),
      hard: boolean({ description: "Permanently delete the row and its search index entry. Default false." }).default(false),
      reason: string().default(""),
      agent: string().optional(),
    }),
  },
  async (ctx: MCtx, input) => {
    const type = assertOneOf(input.type.trim().toLowerCase(), ["claim", "episode", "task"] as const, "type");
    const agent = input.agent?.trim() || null;
    const reason = clip(input.reason.trim(), 1000);
    return ctx.sql.transaction((tx) => {
      const now = Date.now();
      if (type === "claim") {
        const claim = resolveClaim(tx, input.id);
        if (!claim) throw new Error(`Claim not found: "${input.id}"`);
        if (input.hard) {
          tx.exec("DELETE FROM claim_evidence WHERE claim_id = ?", claim.id);
          deindex(tx, "claim", claim.id);
          tx.exec("DELETE FROM claims WHERE id = ?", claim.id);
          journal(tx, "claim.purge", { actor: agent, refType: "claim", refId: claim.id, detail: { reason, text: claim.text } });
          return { type, id: claim.id, mode: "purged" as const };
        }
        const withdrawn: ClaimRow = {
          ...claim,
          status: "withdrawn",
          valid_to: claim.valid_to ?? now,
          updated_at: now,
        };
        tx.exec("UPDATE claims SET status = ?, valid_to = ?, updated_at = ? WHERE id = ?", withdrawn.status, withdrawn.valid_to, now, claim.id);
        indexClaim(tx, withdrawn);
        journal(tx, "claim.withdraw", { actor: agent, refType: "claim", refId: claim.id, detail: { reason } });
        return { type, id: claim.id, mode: "withdrawn" as const };
      }
      if (type === "episode") {
        const episode = resolveEpisode(tx, input.id);
        if (!episode) throw new Error(`Episode not found: "${input.id}"`);
        if (!input.hard) throw new Error("Episodes are append-only evidence; pass hard=true to purge one");
        tx.exec("UPDATE claims SET episode_id = NULL WHERE episode_id = ?", episode.id);
        tx.exec("DELETE FROM claim_evidence WHERE episode_id = ?", episode.id);
        deindex(tx, "episode", episode.id);
        tx.exec("DELETE FROM episodes WHERE id = ?", episode.id);
        journal(tx, "episode.purge", { actor: agent, refType: "episode", refId: episode.id, detail: { reason } });
        return { type, id: episode.id, mode: "purged" as const };
      }
      const task = resolveTask(tx, input.id);
      if (!task) throw new Error(`Task not found: "${input.id}"`);
      if (input.hard) {
        deindex(tx, "task", task.id);
        tx.exec("DELETE FROM tasks WHERE id = ?", task.id);
        journal(tx, "task.purge", { actor: agent, refType: "task", refId: task.id, detail: { reason } });
        return { type, id: task.id, mode: "purged" as const };
      }
      tx.exec("UPDATE tasks SET status = 'dropped', updated_at = ? WHERE id = ?", now, task.id);
      const updated = { ...task, status: "dropped", updated_at: now };
      indexTask(tx, updated);
      journal(tx, "task.drop", { actor: agent, refType: "task", refId: task.id, detail: { reason } });
      return { type, id: task.id, mode: "dropped" as const };
    });
  },
);

export const taskAdd = mutation(
  {
    description: "Record an open loop, promise or follow-up so any agent can pick it up later.",
    input: object({
      title: string({ description: "One actionable sentence." }),
      detail: string().default(""),
      project: string({ description: "Project slug or name." }).optional(),
      owner: string({ description: "Who owns it: the user, an agent lane, or a person." }).optional(),
      dueAt: string({ description: "Optional ISO 8601 due date." }).optional(),
      claimId: string({ description: "Optional claim this task came from." }).optional(),
      agent: string().optional(),
    }),
  },
  async (ctx: MCtx, input) => {
    const title = cleanText(input.title, "title", 300);
    const detail = clip(input.detail.trim(), 5000);
    const project = input.project?.trim() ? slugify(input.project) : null;
    const owner = input.owner?.trim() ? clip(input.owner.trim(), 100) : null;
    const dueAt = parseDate(input.dueAt, "dueAt");
    const agent = input.agent?.trim() || null;
    return ctx.sql.transaction((tx) => {
      let claimId: string | null = null;
      if (input.claimId?.trim()) {
        const claim = resolveClaim(tx, input.claimId);
        if (!claim) throw new Error(`Claim not found: "${input.claimId}"`);
        claimId = claim.id;
      }
      const now = Date.now();
      const task: TaskRow = {
        id: crypto.randomUUID(),
        title,
        detail,
        status: "open",
        owner,
        project,
        due_at: dueAt,
        claim_id: claimId,
        created_at: now,
        updated_at: now,
      };
      insertTask(tx, task);
      journal(tx, "task.create", { actor: agent, refType: "task", refId: task.id, detail: { project, owner } });
      return taskOut(task);
    });
  },
);

export const taskUpdate = mutation(
  {
    description: "Update a task's status, title, detail, project, owner or due date. Empty string clears project, owner or dueAt.",
    input: object({
      id: string({ description: "Task id, or its first 4+ characters." }),
      status: string({ description: `One of: ${TASK_STATUSES.join(", ")}.` }).optional(),
      title: string().optional(),
      detail: string().optional(),
      project: string().optional(),
      owner: string().optional(),
      dueAt: string().optional(),
      agent: string().optional(),
    }),
  },
  async (ctx: MCtx, input) => {
    const agent = input.agent?.trim() || null;
    return ctx.sql.transaction((tx) => {
      const task = resolveTask(tx, input.id);
      if (!task) throw new Error(`Task not found: "${input.id}"`);
      const status = input.status ? assertOneOf(input.status.trim().toLowerCase(), TASK_STATUSES, "status") : task.status;
      const title = input.title === undefined ? task.title : cleanText(input.title, "title", 300);
      const detail = input.detail === undefined ? task.detail : clip(input.detail.trim(), 5000);
      const project =
        input.project === undefined ? task.project : input.project.trim() ? slugify(input.project) : null;
      const owner = input.owner === undefined ? task.owner : input.owner.trim() ? clip(input.owner.trim(), 100) : null;
      const dueAt =
        input.dueAt === undefined ? task.due_at : input.dueAt.trim() ? parseDate(input.dueAt, "dueAt") : null;
      const next: TaskRow = {
        ...task,
        status,
        title,
        detail,
        project,
        owner,
        due_at: dueAt,
        updated_at: Date.now(),
      };
      tx.exec(
        "UPDATE tasks SET title = ?, detail = ?, status = ?, owner = ?, project = ?, due_at = ?, updated_at = ? WHERE id = ?",
        next.title,
        next.detail,
        next.status,
        next.owner,
        next.project,
        next.due_at,
        next.updated_at,
        next.id,
      );
      indexTask(tx, next);
      journal(tx, "task.update", { actor: agent, refType: "task", refId: next.id, detail: { status: next.status } });
      return taskOut(next);
    });
  },
);

export const taskList = query(
  {
    description: "List open loops. Without status, returns open, doing and waiting tasks ordered by due date then creation.",
    input: object({
      status: string({ description: `Optional exact status: ${TASK_STATUSES.join(", ")}.` }).optional(),
      project: string({ description: "Optional project slug or name." }).optional(),
      limit: number().default(20),
    }),
    output: TaskListOutput,
  },
  async (ctx: QCtx, input) => {
    const limit = clampLimit(input.limit, 100);
    const bindings: Array<string | number> = [];
    const where: string[] = [];
    if (input.status) {
      const status = assertOneOf(input.status.trim().toLowerCase(), TASK_STATUSES, "status");
      where.push("status = ?");
      bindings.push(status);
    } else {
      where.push("status IN ('open', 'doing', 'waiting')");
    }
    if (input.project?.trim()) {
      where.push("project = ?");
      bindings.push(slugify(input.project));
    }
    bindings.push(limit);
    const rows = ctx.sql
      .exec<TaskRow>(
        `SELECT ${TASK_COLUMNS} FROM tasks WHERE ${where.join(" AND ")} ORDER BY due_at IS NULL, due_at, created_at LIMIT ?`,
        ...bindings,
      )
      .toArray();
    return rows.map(taskOut);
  },
);

export const listEntities = query(
  {
    description: "List entity pages (people, projects, orgs, tools, repos, concepts), newest updated first.",
    input: object({
      type: string({ description: `Optional: ${ENTITY_TYPES.join(", ")}.` }).optional(),
      status: string({ description: "active, archived or all. Default active." }).default("active"),
      limit: number().default(50),
    }),
    output: EntityListOutput,
  },
  async (ctx: QCtx, input) => {
    const limit = clampLimit(input.limit, 200);
    const bindings: Array<string | number> = [];
    const where: string[] = [];
    if (input.type) {
      where.push("type = ?");
      bindings.push(assertOneOf(input.type.trim().toLowerCase(), ENTITY_TYPES, "type"));
    }
    if (input.status !== "all") {
      where.push("status = ?");
      bindings.push(input.status.trim().toLowerCase());
    }
    bindings.push(limit);
    const rows = ctx.sql
      .exec<EntityRow>(
        `SELECT ${ENTITY_COLUMNS} FROM entities ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY updated_at DESC LIMIT ?`,
        ...bindings,
      )
      .toArray();
    return rows.map(entityOut);
  },
);

export const exportEntity = query(
  {
    description: "Export one entity page as portable Markdown with its claims, links, preferences and open loops. Use for backup, handoff or syncing into a notes wiki.",
    input: object({ entity: string({ description: "Entity name, slug or id." }) }),
  },
  async (ctx: QCtx, input) => {
    const entity = findEntity(ctx.sql, input.entity);
    if (!entity) throw new Error(`Entity not found: "${input.entity}"`);
    return { slug: entity.slug, entity: entityOut(entity), markdown: entityMarkdown(ctx.sql, entity) };
  },
);

export const stats = query(
  {
    description: "Show counts of entities, claims by kind, episodes, links and open tasks, plus the latest journal entries.",
    input: object({}),
    output: StatsOutput,
  },
  async (ctx: QCtx) => {
    const count = (table: string, where = "1=1"): number =>
      ctx.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).one().n;
    const byKind: Record<string, number> = {};
    for (const row of ctx.sql
      .exec<{ kind: string; n: number }>("SELECT kind, COUNT(*) AS n FROM claims WHERE status = 'active' GROUP BY kind")
      .toArray()) {
      byKind[row.kind] = row.n;
    }
    const history = ctx.sql
      .exec<{
        id: string;
        at: number;
        actor: string | null;
        action: string;
        ref_type: string | null;
        ref_id: string | null;
        detail: string;
      }>("SELECT id, at, actor, action, ref_type, ref_id, detail FROM journal ORDER BY at DESC LIMIT 10")
      .toArray()
      .map((j) => ({
        id: j.id,
        at: iso(j.at),
        ...(j.actor !== null ? { actor: j.actor } : {}),
        action: j.action,
        ...(j.ref_type !== null ? { refType: j.ref_type } : {}),
        ...(j.ref_id !== null ? { refId: j.ref_id } : {}),
        detail: j.detail,
      }));
    return {
      counts: {
        entities: count("entities"),
        claims: count("claims"),
        claimsActive: count("claims", "status = 'active'"),
        claimsSuperseded: count("claims", "status = 'superseded'"),
        episodes: count("episodes"),
        links: count("links"),
        tasks: count("tasks"),
        tasksOpen: count("tasks", "status IN ('open', 'doing', 'waiting')"),
      },
      activeByKind: byKind,
      journal: history,
      generatedAt: iso(Date.now()),
    };
  },
);

export default defineApp(requirements, {
  tools: router(
    {
      remember,
      upsertEntity,
      link,
      note,
      search,
      context,
      brief,
      correct,
      forget,
      taskAdd,
      taskUpdate,
      taskList,
      listEntities,
      exportEntity,
      stats,
    },
    {
      title: "Shared brain",
      description:
        "Evidence-backed shared memory for every agent: decisions, preferences, lessons, facts, commitments, entity pages, links and open loops in one SQLite + FTS5 store.",
      instructions:
        "Before work that changes files, state or plans, call `brief` with `project` set to the working directory. Before answering about a person, project, org or tool, call `context` for it. Use `search` across everything. Before the final reply, call `remember` once per durable decision, preference, lesson, commitment or fact this task produced, as one self-contained claim with names and dates. Skip `brief` and `remember` for one-line questions, read-only lookups and delegated subagents; still call `context` before answering about an entity. To change a saved claim, use `correct` (supersede) instead of adding a contradiction. Never store secrets, tokens, passwords, OTPs, raw private chat, or anyone's health, pay or private life.",
    },
  ),
});
