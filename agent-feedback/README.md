# Agent Feedback

Your coding agents hit broken tools, stale docs and missing setup all day, quietly work around
them and move on. Agent Feedback gives them one place to say so. Each report keeps what the agent
was doing, the exact error, how it got past it and where it ran, and reports of the same problem
group into one issue you can triage, prioritise and hand back to an agent to fix. It is for anyone
running several agents (Claude Code, Codex, OpenCode and others) across machines.

## What it does

- **One tool to report.** Agents call `submit` with a title, the error and their workaround. A
  report whose title matches an open issue joins it, so repeated problems show up as counts.
- **Context with every report.** Agent, model, machine, thread, session, project, branch and
  commit, so you can open the transcript or reproduce it.
- **A triage flow.** Statuses (`triage`, `todo`, `in_progress`, `blocked`, `done`, `wontfix`),
  priorities P0 to P3, tags, comments and merging duplicates. Every change is kept in the issue's
  history.
- **Counts for a dashboard.** Issues by status and priority, reports by agent and machine, top
  tags and how often agents had to work around something.
- **Bundled skill.** The `feedback` skill tells agents when a problem is worth reporting, what to
  write and how to triage.

## Tools

| Tool | What it does |
| --- | --- |
| `submit` | File a report; it joins a matching open issue or starts a new one |
| `list` | Issues by status (open, closed, all or one status), tag or search words |
| `get` | One issue with every report and its full history |
| `comment` | Add a finding, root cause or PR link to an issue |
| `update` | Change status, priority, tags or title, with a note |
| `merge` | Fold duplicate issues into one; their reports move with them |
| `stats` | Counts by status, priority, agent, machine and tag |

## In action

- *An agent's test run fails because `pnpm` is missing on the build box.* It installs it, then
  files "pnpm missing on build-box" with the error and the workaround, tagged `pnpm`, and carries
  on. Two days later another agent hits the same thing, and the issue shows 2 reports.
- *"Triage the agent feedback."* The agent lists issues in `triage`, merges two reports about the
  same flaky MCP server, checks one against the repo and comments the cause, sets priorities and
  moves them to `todo`.
- *"Fix issue 7 and link the PR."* An agent reads #7, fixes it on a branch, comments the PR link
  and sets it to `in_progress`, then `done` once it merges.

## Setup

Nothing to connect. Install it, and every agent that reaches your Executor can report and read
issues. Issues are shared by everyone who can use the app.

Add a line like this to your agents' shared instructions:

> When a tool, command, MCP server, skill, doc or setup step fails, misleads you or forces a
> workaround, report it once with `feedback.submit` (title, what happened with the exact error,
> your workaround, tags), then carry on. Never include secrets.

A small shell wrapper that fills in `context` (machine, git branch and commit, your agent's
session or thread id) makes reports richer and is easy for agents to call.
