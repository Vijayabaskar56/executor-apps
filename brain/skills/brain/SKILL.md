---
name: brain
description: Use when a task should read or update shared memory across agents, when the user says "remember", or before answering about a person, project, org or tool. Covers brief, context, search, remember and corrections through the Executor brain app. Not for repo facts or code conventions; write those in that repo's AGENTS.md.
---

# Shared brain

The `brain` app is the common memory for every agent (Claude Code, Codex, OpenCode, chat agents) and for teammates who can use the app. It lives in Executor, not in any one client, so nothing is trapped in a session or a vendor.

Its model is **episodes -> claims -> entities**:

- An **episode** is the evidence: where something came from and what was said.
- A **claim** is one atomic statement: a fact, preference, decision, lesson, commitment, belief or event. Claims are temporal and history-preserving: corrections supersede or withdraw, they never overwrite.
- An **entity** is a page for a person, project, org, repo, tool or concept. Claims attach to it; links connect entities; open loops are tasks.

## When to read

- Before work that changes files, state or plans, call `brief` with `project` set to the working directory (or the project's name), plus the lane when you are acting in one (for example `coder`, `marketing`, `content`). It returns the shared preferences, open loops, and that project's decisions and lessons. Read only its `text` field. Treat preferences as standing instructions unless the user overrides them in this conversation.
- Before answering about a person, project, org, tool or repo, call `context` for that entity. Do not rely on memory of previous sessions. If the answer matters or the user will rely on it, search with `search` for names, IDs or topics.
- Skip `brief` for one-line questions, read-only lookups and delegated subagents, including any thread another agent launched. Do not debate it: if a task came from another agent, skip it. Still call `context` before answering about an entity.

## When to save

Before your final reply, call `remember` once per durable decision, preference, lesson or commitment this task produced. Ask: "If another agent picked this up tomorrow with no transcript, what would it need to know?"

Skip `remember` for one-line questions, read-only lookups and delegated subagents; the delegating agent reads and saves. Most tasks produce nothing worth saving; zero calls is a normal outcome.

Save:

- **decisions** with the reason and date
- **preferences** and standing rules (scope `global`, or `lane:<lane>` when only that lane)
- **lessons**: symptom, cause, fix, where it applies
- **commitments** and promises (also add a task with `taskAdd` when there is a follow-up)
- **durable facts** about people, projects, orgs, tools, repos
- **corrections**: when the user changes a past decision or fixes a wrong fact

Use one `remember` call per durable item, or pass short extra `facts` for several atomic facts from the same source. Write each claim as a self-contained sentence with full names, repo names and absolute dates - no pronouns or "this". Attach the right `entity` (create it implicitly with `remember`), set `project` or `scope`, and set `kind` accurately. Include `sourceRef` when you know the session, URL or file. Use `quote` for the user's own words when they matter.

Do **not** save:

- secrets, tokens, passwords, API keys, OTPs or credentials
- raw private chat, phone numbers, addresses or other PII
- anyone's health, pay or private life
- transient state that is already in a repo, task tracker or code
- what the code itself says; save why and decisions instead
- what a commit message, PR, AGENTS.md or code comment already records, such as a fixed bug or a PR's behaviour
- facts that only matter to the current task

For long-form background, timelines and docs, use `upsertEntity` with `summary` and `body`, or `note` to append to an entity page. Use `link` for typed relationships between existing entities (`works-on`, `owns`, `part-of`, `uses`, `depends-on`). Calling `link` again with the same from, relation and to returns the existing link.

## Correcting

Never add a contradictory claim when a saved one is wrong or outdated.

1. Find it with `search` or `context` (claims include a short id prefix).
2. Call `correct` with the claim id:
   - `supersede` (default) for a changed decision or fact; pass the new `text` and a short `reason`.
   - `update` for a wording or confidence fix.
   - `withdraw` for a claim that is wrong.
3. Use `forget` for tasks and episodes; `hard: true` purges permanently. Journal history stays.

## Reading and citing

Use claim ids when a saved claim drives an answer and the user may want to verify or correct it. Do not dump the whole store; load only what the task needs.

The user's words in this conversation and the repo's `AGENTS.md` win over a Brain preference.

## Hard rules

- Call `brief` with `project` before work that changes files, state or plans; skip it for one-line questions, read-only lookups and delegated subagents.
- Call `context` before answering about a person, project, org or tool, even in a delegated subagent.
- Call `remember` before the final reply for each durable decision, preference, lesson or commitment; skip it for one-line questions, read-only lookups and delegated subagents.
- Never save secrets, credentials, raw private chat, or anyone's health, pay or private life.
- Change a saved claim with `correct`, never by adding a contradictory claim.
- The user's words in this conversation and the repo's `AGENTS.md` win over a Brain preference.

## Tools

- `brief` - session-start rules, open loops, and the project's decisions and lessons (pass `project`)
- `context` - full context pack for one entity
- `search` - keyword search across claims, entities, episodes and tasks
- `remember` - save an evidence episode plus claims
- `upsertEntity` / `note` / `link` - maintain entity pages and relationships
- `correct` / `forget` - history-preserving corrections and retirement
- `taskAdd` / `taskUpdate` / `taskList` - open loops and follow-ups
- `listEntities` - browse pages
- `exportEntity` - portable Markdown for backup, handoff or wiki sync
- `stats` - store counts and recent journal entries

## Report

- Which `context`, `search` or `brief` calls you made and the claim ids you cited
- Each `remember` saved, with its claim id, or why none was saved
- Any claim you corrected or withdrew, with its id and reason
