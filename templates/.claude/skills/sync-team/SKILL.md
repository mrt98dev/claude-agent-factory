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
4. **Versioned documents (00, 01, 02, 03, 04, 06, 08):** after changing one, bump its `Version` header (minor for edits, major for scope/stack/contract/acceptance changes), update `Updated`/`By`, and add a row at the top of `.team/CHANGELOG.md` (date · document · version · who · what & why · ref). The previous version is saved automatically in `.team/history/`.
5. Significant technical decision → short ADR in `.team/06-DECISIONS.md` (context, decision, consequences). Lessons learned → `.team/07-KNOWLEDGE.md`.
6. Valid task statuses (always in English): `Todo`, `In Progress`, `Review`, `Blocked`, `Done` (only `qa-lead` may set `Done`, after `code-reviewer` APPROVE).
7. Archive: when `05-TASK-BOARD.md` has more than ~30 `Done` rows, `qa-lead` moves them (unchanged) to `.team/archive/05-TASK-ARCHIVE.md`, keeping the table header.
8. Respect `.team/` ownership (see *Definition of Ready / Done* in `CLAUDE.md`); a hook blocks edits to files you do not own — put the content in your report to your Lead/PM instead.
