# Brain

Brain gives all your agents one shared memory. Claude Code, Codex, OpenCode and chat agents read
the same decisions, preferences, lessons, people and projects, so what one agent learns the next
one already knows. It is for anyone who runs more than one agent and is tired of repeating
themselves.

## What it does

- **Remembers with a source.** Every saved note keeps where it came from (a session, URL or quote),
  so you can tell why an agent believes something.
- **Keeps history.** A correction replaces a note without erasing it. The old version stays, with
  when and why it changed.
- **Pages for people, projects, orgs, repos and tools.** Notes attach to a page, and pages link to
  each other (`works-on`, `owns`, `part-of`).
- **Open loops.** Commitments and follow-ups carry across sessions and agents as tasks.
- **Fast, private search.** Full-text search over everything in the app's own SQLite database. No
  embeddings, no outside services, no accounts to connect.
- **Tells agents when to read and save.** The bundled `brain` skill says when to check memory and
  what is worth saving, and keeps secrets and private details out.

## Tools

| Tool | What it does |
| --- | --- |
| `brief` | Start-of-task summary: standing preferences, open loops, decisions and lessons. Pass `project` (a name or working directory) to scope it to that project and its linked repos |
| `context` | Everything known about one person, project, org, repo or tool |
| `search` | Full-text search across notes, pages, sources and tasks, with filters |
| `remember` | Save one decision, preference, lesson, commitment or fact with its source |
| `correct` | Replace or withdraw a saved note, keeping its history |
| `forget` | Withdraw a note or task, or delete it for good |
| `upsertEntity` | Create or update a page |
| `note` | Add to or rewrite a page's body |
| `link` | Connect two pages with a named relation |
| `taskAdd`, `taskUpdate`, `taskList` | Track open loops and follow-ups |
| `listEntities` | List pages by type or status |
| `exportEntity` | Export one page with its notes and links as Markdown |
| `stats` | Counts and the latest changes |

## In action

- *"We're moving the Atlas app from Expo Router to React Navigation. Remember that."* The agent
  saves a decision on the Atlas project page, with today's date and your words as the source.
- *A week later, in another tool: "What did we decide about navigation in Atlas?"* That agent
  calls `context` for Atlas and answers from the saved decision, citing when it was made.
- *"Actually, we're staying on Expo Router."* The agent calls `correct`. The old decision is marked
  replaced, the new one is active, and both stay visible in Atlas's history.
- *"What do you know about Maya Chen?"* The agent returns Maya's page: her role, the projects she
  works on and any open follow-ups with her.

## Setup

Nothing to connect. Install it, and every agent that reaches your Executor can use it. Brain's data
is shared by everyone who can use the app, so keep app access to the people you mean to share
memory with.

Add a line like this to your agents' shared instructions so they use it without being asked:

> Before work that changes files, state or plans, call `brain.brief` with `project` set to the
> working directory. Before answering about a
> person, project, org or tool, call `brain.context`. Before your final reply, call
> `brain.remember` once per durable decision, preference, lesson or commitment.
