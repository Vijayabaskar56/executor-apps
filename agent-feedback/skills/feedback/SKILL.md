---
name: feedback
description: Use when a tool, command, MCP server, skill, doc or setup step fails, misleads you or forces a workaround while you work, or when asked to triage agent feedback. Files one report per problem. Not for bugs in the code you were asked to change.
---

# Agent feedback

The owner wants to know what slows agents down. Report a problem in your environment, not in
the task's own code: a command that errors, an MCP server that will not connect, a skill or
instructions file that is wrong or out of date, a missing env var, a flaky test runner, a tool
that needs a retry. Report it even when you got past it; the workaround is the most useful part.

## Report

If your instructions name a wrapper command for feedback, use it: it fills in context for you.
Otherwise call this app's `submit`:

```json
{
  "title": "pnpm missing on build-box, test script fails",
  "intent": "Run the repo's test suite",
  "whatHappened": "`pnpm test` printed: command not found: pnpm",
  "workaround": "Installed pnpm with corepack enable, then reran",
  "tags": ["pnpm", "setup"],
  "context": { "agent": "claude-code", "model": "…", "machine": "build-box", "project": "web", "branch": "main" }
}
```

- Title: the problem in one line, naming the tool and the symptom. The same title as an open
  issue adds your report to it; `issue: N` adds it to issue N.
- `whatHappened`: the exact error text, the command and what you expected.
- `workaround`: what you did instead, or leave it empty if you were stuck.
- Tags: the tool or area, such as `git`, `mcp`, `skills`, `ci`.
- Fill in whatever `context` you know: agent, model, machine, thread or session id, project, folder,
  branch, commit.
- Never include secrets, tokens or private user data. Keep going with your task after reporting.

**Done when** `submit` returns the issue number; mention it in your reply.

## Triage

1. `list` with `status: "triage"`, then `get` each one.
2. Merge duplicates with `merge` into the oldest clear issue.
3. Check the report against the repo, the agent's transcript (by `sessionId` or `threadId`) or a
   rerun. `comment` what you found: the cause, the file and line, a reproduction.
4. `update` the priority (0 urgent, 1 high, 2 medium, 3 low) and move it to `todo`, or to
   `wontfix` with a note. Use `blocked` when only the owner can unblock it.
5. For a clear fix, hand it to an agent on its own branch, set `in_progress`, and comment the PR
   link. Set `done` once it merges.

**Done when** no issue is left in `triage`.
