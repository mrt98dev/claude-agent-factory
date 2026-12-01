---
name: sync-team
description: 'Sync task status, design decisions and clarifications into the .team/ folder so every agent works from the same information.'
allowed-tools: Read, Write, Edit, Glob, Grep
---

# Team Sync

Use after every analysis step, task split, finished module or new decision.

## Steps
1. Re-read the relevant `.team/` files (`00` to `08`) before writing, so nothing is overwritten.
2. Update `.team/05-TASK-BOARD.md`: status, owner/branch, dependencies, expected files, notes.
3. Make sure User answers are in `.team/01-CLARIFICATIONS.md` and reflected in the requirement/design/architecture documents.
4. Significant technical decision → short ADR in `.team/06-DECISIONS.md` (context, decision, consequences). Lessons learned → `.team/07-KNOWLEDGE.md`.
5. Valid task statuses (always in English): `Todo`, `In Progress`, `Review`, `Blocked`, `Done` (only `qa-lead` may set `Done`, after `code-reviewer` APPROVE).
6. Respect `.team/` ownership (see *Definition of Ready / Done* in `CLAUDE.md`); a hook blocks edits to files you do not own — put the content in your report to your Lead/PM instead.
