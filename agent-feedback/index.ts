import { array, defineApp, mutation, number, object, query, router, string, type MutationContext, type QueryContext } from "apps";

// Agents report problems they hit while working: broken tools, missing setup, wrong docs, flaky
// commands. Each report lands on an issue; the triage agent merges duplicates, sets a priority
// and hands fixes out. A local wrapper command can fill in the machine and thread context.
const requirements = { icons: [{ src: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiByeD0iMTQiIGZpbGw9IiNkOTQ4MGYiLz48cGF0aCBkPSJNMTYgMThoMzJhNCA0IDAgMCAxIDQgNHYxOGE0IDQgMCAwIDEtNCA0SDMwbC05IDh2LThoLTVhNCA0IDAgMCAxLTQtNFYyMmE0IDQgMCAwIDEgNC00eiIgZmlsbD0iI2ZmZiIvPjxyZWN0IHg9IjMwIiB5PSIyMyIgd2lkdGg9IjQiIGhlaWdodD0iMTEiIHJ4PSIyIiBmaWxsPSIjZDk0ODBmIi8+PGNpcmNsZSBjeD0iMzIiIGN5PSIzOC41IiByPSIyLjQiIGZpbGw9IiNkOTQ4MGYiLz48L3N2Zz4=", mimeType: "image/svg+xml" }] };
type SqlCtx = QueryContext<typeof requirements> | MutationContext<typeof requirements>;

const STATUSES = ["triage", "todo", "in_progress", "blocked", "done", "wontfix", "duplicate"] as const;
const OPEN = ["triage", "todo", "in_progress", "blocked"];
// `duplicate` is set only by merge.
const SETTABLE = STATUSES.filter((s) => s !== "duplicate");
const MAX_SHORT = 300;
const MAX_LONG = 6000;

const Context = object({
  agent: string({ description: "claude-code, codex, opencode, grok or antigravity" }).default(""),
  model: string().default(""),
  machine: string({ description: "Machine name, such as laptop or build-box" }).default(""),
  threadId: string({ description: "The chat or thread id in your agent app, such as T3 Code" }).default(""),
  sessionId: string({ description: "The agent's own session id, to find its transcript later" }).default(""),
  threadTitle: string().default(""),
  project: string({ description: "Project or repo name" }).default(""),
  cwd: string().default(""),
  branch: string().default(""),
  commit: string().default(""),
});

const ReportOut = object({
  id: string(), intent: string(), whatHappened: string(), workaround: string(),
  agent: string(), model: string(), machine: string(), threadId: string(), sessionId: string(),
  threadTitle: string(), project: string(), cwd: string(), branch: string(), commit: string(), createdAt: string(),
});
const EventOut = object({ kind: string(), author: string(), body: string(), createdAt: string() });
const issueFields = {
  number: number(), title: string(), status: string(), priority: number().optional(), tags: array(string()),
  duplicateOf: number().optional(), reportCount: number(), agents: array(string()), hasWorkaround: number(),
  createdAt: string(), updatedAt: string(),
};
const IssueOut = object(issueFields);
const IssueDetail = object({ ...issueFields, reports: array(ReportOut), events: array(EventOut) });

type IssueRow = {
  id: number; title: string; status: string; priority: number | null; tags_json: string; duplicate_of: number | null;
  created_at: number; updated_at: number; report_count: number; agents: string | null; workarounds: number;
};
type ReportRow = {
  id: string; intent: string; what_happened: string; workaround: string; agent: string; model: string; machine: string;
  thread_id: string; session_id: string; thread_title: string; project: string; cwd: string; branch: string;
  git_commit: string; created_at: number;
};

const iso = (ms: number) => new Date(ms).toISOString();
const short = (text: string) => text.trim().slice(0, MAX_SHORT);
const long = (text: string) => text.trim().slice(0, MAX_LONG);
const normalTitle = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const cleanTags = (tags: readonly string[]) =>
  [...new Set(tags.map((t) => t.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-")).filter(Boolean))].slice(0, 12);

const ISSUE_SELECT = `
  SELECT i.id, i.title, i.status, i.priority, i.tags_json, i.duplicate_of, i.created_at, i.updated_at,
    (SELECT COUNT(*) FROM reports r WHERE r.issue_id = i.id) AS report_count,
    (SELECT group_concat(DISTINCT r.agent) FROM reports r WHERE r.issue_id = i.id AND r.agent <> '') AS agents,
    (SELECT COUNT(*) FROM reports r WHERE r.issue_id = i.id AND r.workaround <> '') AS workarounds
  FROM issues i`;

const toIssue = (row: IssueRow) => ({
  number: row.id, title: row.title, status: row.status, priority: row.priority ?? undefined,
  tags: JSON.parse(row.tags_json) as string[], duplicateOf: row.duplicate_of ?? undefined,
  reportCount: row.report_count, agents: row.agents ? row.agents.split(",") : [], hasWorkaround: row.workarounds,
  createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
});

const toReport = (r: ReportRow) => ({
  id: r.id, intent: r.intent, whatHappened: r.what_happened, workaround: r.workaround, agent: r.agent, model: r.model,
  machine: r.machine, threadId: r.thread_id, sessionId: r.session_id, threadTitle: r.thread_title, project: r.project,
  cwd: r.cwd, branch: r.branch, commit: r.git_commit, createdAt: iso(r.created_at),
});

function issueRow({ sql }: SqlCtx, n: number): IssueRow {
  const row = sql.exec<IssueRow>(`${ISSUE_SELECT} WHERE i.id = CAST(? AS INTEGER)`, n).toArray()[0];
  if (!row) throw new Error(`No feedback issue #${n}. List them with list.`);
  return row;
}

function logEvent({ sql }: MutationContext<typeof requirements>, issue: number, kind: string, author: string, body: string) {
  const now = Date.now();
  sql.exec("INSERT INTO events (id, issue_id, kind, author, body, created_at) VALUES (?, CAST(? AS INTEGER), ?, ?, ?, ?)",
    crypto.randomUUID(), issue, kind, short(author) || "agent", long(body), now);
  sql.exec("UPDATE issues SET updated_at = ? WHERE id = CAST(? AS INTEGER)", now, issue);
}

export const submit = mutation(
  {
    description:
      "Report a problem you hit while working: a tool, command, MCP server, skill, doc or setup step that failed, " +
      "misled you or made you work around it. If your setup has a wrapper command that fills in context, prefer it. " +
      "A report with the same title as an open issue, or with `issue` set, is added to that issue.",
    input: object({
      title: string({ description: "The problem in one line, such as `deploy CLI fails with NotSignedIn on the build box`" }),
      intent: string({ description: "What you were trying to do" }),
      whatHappened: string({ description: "What went wrong, with the exact error" }),
      workaround: string({ description: "How you got past it, or empty if you could not" }).default(""),
      tags: array(string()).default([]),
      issue: number({ description: "Add this report to an existing issue number" }).optional(),
      context: Context.optional(),
    }),
    output: object({ number: number(), created: number(), reportCount: number() }),
  },
  async (ctx: MutationContext<typeof requirements>, input) => {
    const title = short(input.title);
    const whatHappened = long(input.whatHappened);
    if (!title || !whatHappened) throw new Error("A report needs a title and whatHappened");
    const { sql } = ctx;
    const c = input.context ?? { agent: "", model: "", machine: "", threadId: "", sessionId: "", threadTitle: "", project: "", cwd: "", branch: "", commit: "" };
    const now = Date.now();
    return sql.transaction(() => {
      let number = input.issue;
      if (number !== undefined) {
        number = issueRow(ctx, number).duplicate_of ?? number;
      } else {
        const open = sql.exec<{ id: number; title: string }>(
          `SELECT id, title FROM issues WHERE status IN (${OPEN.map(() => "?").join(", ")})`, ...OPEN).toArray();
        number = open.find((o) => normalTitle(o.title) === normalTitle(title))?.id;
      }
      const created = number === undefined;
      if (created) {
        number = sql.exec<{ id: number }>(
          "INSERT INTO issues (title, status, tags_json, created_at, updated_at) VALUES (?, 'triage', ?, ?, ?) RETURNING id",
          title, JSON.stringify(cleanTags(input.tags)), now, now).one().id as number;
      } else {
        const row = issueRow(ctx, number!);
        const tags = cleanTags([...JSON.parse(row.tags_json), ...input.tags]);
        sql.exec("UPDATE issues SET tags_json = ?, updated_at = ? WHERE id = CAST(? AS INTEGER)", JSON.stringify(tags), now, number!);
      }
      sql.exec(
        `INSERT INTO reports (id, issue_id, intent, what_happened, workaround, agent, model, machine, thread_id, session_id,
           thread_title, project, cwd, branch, git_commit, created_at)
         VALUES (?, CAST(? AS INTEGER), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        crypto.randomUUID(), number!, long(input.intent), whatHappened, long(input.workaround), short(c.agent), short(c.model),
        short(c.machine), short(c.threadId), short(c.sessionId), short(c.threadTitle), short(c.project), short(c.cwd),
        short(c.branch), short(c.commit), now,
      );
      return { number: number!, created: created ? 1 : 0, reportCount: issueRow(ctx, number!).report_count };
    });
  },
);

export const list = query(
  {
    description: "List feedback issues, most recently updated first. `status` is open (default), closed, all, or one status: " + STATUSES.join(", ") + ".",
    input: object({
      status: string().default("open"),
      tag: string().default(""),
      search: string({ description: "Words to find in titles and reports" }).default(""),
      limit: number().default(50),
    }),
    output: array(IssueOut),
  },
  async ({ sql }: QueryContext<typeof requirements>, { status, tag, search, limit }) => {
    const where: string[] = [];
    const args: (string | number)[] = [];
    const closed = STATUSES.filter((s) => !OPEN.includes(s));
    const statuses = status === "all" ? [] : status === "open" ? OPEN : status === "closed" ? closed : [status];
    if (statuses.length) {
      where.push(`i.status IN (${statuses.map(() => "?").join(", ")})`);
      args.push(...statuses);
    }
    if (tag.trim()) {
      where.push("EXISTS (SELECT 1 FROM json_each(i.tags_json) WHERE value = ?)");
      args.push(tag.trim().toLowerCase());
    }
    for (const word of search.trim().split(/\s+/).filter(Boolean).slice(0, 6)) {
      where.push(`(i.title LIKE ? OR EXISTS (SELECT 1 FROM reports r WHERE r.issue_id = i.id AND (r.what_happened LIKE ? OR r.workaround LIKE ?)))`);
      args.push(`%${word}%`, `%${word}%`, `%${word}%`);
    }
    const sqlText = `${ISSUE_SELECT}${where.length ? ` WHERE ${where.join(" AND ")}` : ""}
      ORDER BY i.updated_at DESC LIMIT CAST(? AS INTEGER)`;
    return sql.exec<IssueRow>(sqlText, ...args, Math.min(Math.max(limit, 1), 200)).toArray().map(toIssue);
  },
);

export const get = query(
  { description: "Read one feedback issue in full: every report with its thread and machine context, and its comment and change history.", input: object({ number: number() }), output: IssueDetail },
  async (ctx: QueryContext<typeof requirements>, { number }) => {
    const issue = toIssue(issueRow(ctx, number));
    const reports = ctx.sql.exec<ReportRow>("SELECT * FROM reports WHERE issue_id = CAST(? AS INTEGER) ORDER BY created_at", number).toArray().map(toReport);
    const events = ctx.sql.exec<{ kind: string; author: string; body: string; created_at: number }>(
      "SELECT kind, author, body, created_at FROM events WHERE issue_id = CAST(? AS INTEGER) ORDER BY created_at", number,
    ).toArray().map((e) => ({ kind: e.kind, author: e.author, body: e.body, createdAt: iso(e.created_at) }));
    return { ...issue, reports, events };
  },
);

export const comment = mutation(
  { description: "Add a comment or finding to a feedback issue, such as a root cause, a reproduction or a PR link.", input: object({ number: number(), body: string(), author: string().default("agent") }), output: object({ number: number() }) },
  async (ctx: MutationContext<typeof requirements>, { number, body, author }) => {
    if (!body.trim()) throw new Error("The comment is empty");
    issueRow(ctx, number);
    ctx.sql.transaction(() => logEvent(ctx, number, "comment", author, body));
    return { number };
  },
);

export const update = mutation(
  {
    description: `Change a feedback issue's status (${SETTABLE.join(", ")}), priority (0 urgent to 3 low, -1 clears), tags (replaces them) or title. Use merge for duplicates.`,
    input: object({
      number: number(),
      status: string().optional(),
      priority: number().optional(),
      tags: array(string()).optional(),
      title: string().optional(),
      author: string().default("agent"),
      note: string({ description: "Why, kept in the issue's history" }).default(""),
    }),
    output: IssueOut,
  },
  async (ctx: MutationContext<typeof requirements>, input) => {
    const row = issueRow(ctx, input.number);
    if (input.status !== undefined && !SETTABLE.includes(input.status as never))
      throw new Error(`status must be one of ${SETTABLE.join(", ")}`);
    if (input.priority !== undefined && ![-1, 0, 1, 2, 3].includes(input.priority)) throw new Error("priority must be 0, 1, 2, 3 or -1 to clear");
    const note = input.note.trim() ? ` (${input.note.trim()})` : "";
    ctx.sql.transaction(() => {
      if (input.status !== undefined && input.status !== row.status) {
        ctx.sql.exec("UPDATE issues SET status = ?, duplicate_of = NULL WHERE id = CAST(? AS INTEGER)", input.status, input.number);
        logEvent(ctx, input.number, "status", input.author, `${row.status} → ${input.status}${note}`);
      }
      if (input.priority !== undefined) {
        const priority = input.priority < 0 ? null : input.priority;
        ctx.sql.exec("UPDATE issues SET priority = ? WHERE id = CAST(? AS INTEGER)", priority, input.number);
        logEvent(ctx, input.number, "priority", input.author, `${priority === null ? "cleared" : `P${priority}`}${note}`);
      }
      if (input.tags !== undefined) {
        const tags = cleanTags(input.tags);
        ctx.sql.exec("UPDATE issues SET tags_json = ? WHERE id = CAST(? AS INTEGER)", JSON.stringify(tags), input.number);
        logEvent(ctx, input.number, "tags", input.author, tags.join(", ") || "(none)");
      }
      if (input.title !== undefined && short(input.title) && short(input.title) !== row.title) {
        ctx.sql.exec("UPDATE issues SET title = ? WHERE id = CAST(? AS INTEGER)", short(input.title), input.number);
        logEvent(ctx, input.number, "title", input.author, `${row.title} → ${short(input.title)}`);
      }
    });
    return toIssue(issueRow(ctx, input.number));
  },
);

export const merge = mutation(
  { description: "Merge duplicate issues into one: their reports and tags move to `into`, and each is closed as a duplicate of it.", input: object({ from: array(number()), into: number(), author: string().default("agent") }), output: IssueOut },
  async (ctx: MutationContext<typeof requirements>, { from, into, author }) => {
    const target = issueRow(ctx, into);
    if (target.status === "duplicate") throw new Error(`#${into} is itself a duplicate of #${target.duplicate_of}; merge into that`);
    const sources = [...new Set(from)].filter((n) => n !== into).map((n) => issueRow(ctx, n));
    if (!sources.length) throw new Error("Name at least one other issue to merge");
    ctx.sql.transaction(() => {
      const tags = cleanTags([...JSON.parse(target.tags_json), ...sources.flatMap((s) => JSON.parse(s.tags_json) as string[])]);
      ctx.sql.exec("UPDATE issues SET tags_json = ? WHERE id = CAST(? AS INTEGER)", JSON.stringify(tags), into);
      for (const s of sources) {
        ctx.sql.exec("UPDATE reports SET issue_id = CAST(? AS INTEGER) WHERE issue_id = CAST(? AS INTEGER)", into, s.id);
        ctx.sql.exec("UPDATE issues SET status = 'duplicate', duplicate_of = CAST(? AS INTEGER), updated_at = ? WHERE id = CAST(? AS INTEGER) OR duplicate_of = CAST(? AS INTEGER)", into, Date.now(), s.id, s.id);
        logEvent(ctx, s.id, "merge", author, `merged into #${into}`);
        logEvent(ctx, into, "merge", author, `merged #${s.id}: ${s.title}`);
      }
    });
    return toIssue(issueRow(ctx, into));
  },
);

export const stats = query(
  {
    description: "Counts for a dashboard or triage pass: issues by status and priority, reports by agent and machine, top tags, and how many reports had a workaround.",
    input: object({}),
    output: object({
      byStatus: array(object({ key: string(), count: number() })),
      byPriority: array(object({ key: string(), count: number() })),
      byAgent: array(object({ key: string(), count: number() })),
      byMachine: array(object({ key: string(), count: number() })),
      tags: array(object({ key: string(), count: number() })),
      reports: number(), withWorkaround: number(),
    }),
  },
  async ({ sql }: QueryContext<typeof requirements>) => {
    const counts = (text: string) => sql.exec<{ key: string; count: number }>(text).toArray();
    const openList = OPEN.map((s) => `'${s}'`).join(", ");
    const totals = sql.exec<{ reports: number; with_workaround: number }>(
      "SELECT COUNT(*) AS reports, COALESCE(SUM(workaround <> ''), 0) AS with_workaround FROM reports").one();
    return {
      byStatus: counts("SELECT status AS key, COUNT(*) AS count FROM issues GROUP BY status ORDER BY count DESC"),
      byPriority: counts(`SELECT COALESCE('P' || priority, 'unset') AS key, COUNT(*) AS count FROM issues WHERE status IN (${openList}) GROUP BY key ORDER BY key`),
      byAgent: counts("SELECT COALESCE(NULLIF(agent, ''), 'unknown') AS key, COUNT(*) AS count FROM reports GROUP BY key ORDER BY count DESC"),
      byMachine: counts("SELECT COALESCE(NULLIF(machine, ''), 'unknown') AS key, COUNT(*) AS count FROM reports GROUP BY key ORDER BY count DESC"),
      tags: counts(`SELECT t.value AS key, COUNT(*) AS count FROM issues i, json_each(i.tags_json) t WHERE i.status IN (${openList}) GROUP BY t.value ORDER BY count DESC LIMIT 20`),
      reports: totals.reports, withWorkaround: totals.with_workaround,
    };
  },
);

export default defineApp(requirements, { tools: router({ submit, list, get, comment, update, merge, stats }) });
