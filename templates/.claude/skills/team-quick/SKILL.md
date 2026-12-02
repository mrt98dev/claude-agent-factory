---
name: team-quick
description: 'Fast lane for a small change (bug fix, copy change, small tweak): skip discovery and analysis, send it to one Lead, then a quick QA check. Type /team-quick <change>.'
disable-model-invocation: true
argument-hint: <small change to make>
allowed-tools: Read, Write, Edit, Glob, Grep
---

# Team Quick (`/team-quick`)

Change requested by the User: $ARGUMENTS

1. **Check it qualifies:** about 3 files or fewer, no API contract / schema / dependency change, no auth or security impact, stack already known in `.team/04-ARCHITECTURE.md`. If not, tell the User it needs the normal flow (`/team-kickoff`) and stop.
2. Add one row to `.team/05-TASK-BOARD.md` (`Q-xx`, owner Lead, expected files).
3. Use a light model for the fast lane (usually `haiku` for the Lead's Worker, `sonnet` for the Lead) per `model-routing`. Delegate to the single Lead that owns the area (`be-lead` or `fe-lead`) with a short brief: change, files, acceptance check, test command. The Lead may do it alone or with one Worker, and commits per `git-workflow`.
4. Ask `qa-lead` for a quick check of just that change (run the relevant tests; no full test plan). Call `code-reviewer` only if the Lead's report shows anything risky.
5. Report to the User in 2–3 sentences, in their language.
