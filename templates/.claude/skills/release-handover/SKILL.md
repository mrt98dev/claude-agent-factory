---
name: release-handover
description: 'Phase 3 release & handover: build the changelog from task commits, list env/migration changes, write deploy steps, smoke tests and a rollback plan into .team/08-RELEASE.md, and update the README. Used by devops-lead (or tech-lead when there is no devops-lead).'
allowed-tools: Read, Write, Edit, Glob, Grep, Bash
---

# Release & Handover

Use after `qa-lead` reports **PASS** for the release scope.

## Steps
1. **Scope:** list the `Done` tasks included (from `.team/05-TASK-BOARD.md`) and the commit range: `git log --oneline <last-release-tag-or-base>..HEAD`.
2. **Changelog:** group by Added / Changed / Fixed / Security, one line per user-visible change, referencing Task IDs. Skip internal refactors unless they matter to operators.
3. **Configuration:** diff `.env.example` (and other config templates) against the previous release; list new/removed/renamed variables with purpose and example values — never real secrets.
4. **Data:** list migrations in order, whether each is reversible, expected duration/locking on large tables, and any data backfill.
5. **Deploy steps:** exact ordered commands per environment (staging first), including migrations and cache/queue restarts. Mark every command that changes a shared environment as **needs User approval**.
6. **Smoke tests:** 3–7 concrete checks after deploy (endpoint + expected result, critical user flow).
7. **Rollback plan:** how to redeploy the previous version, how to revert or forward-fix each migration, and the signal that should trigger a rollback.
8. **Known issues & follow-ups:** open Minor bugs, tech debt, monitoring to watch.
9. Write all of the above into `.team/08-RELEASE.md` under a new `## <version> — <date>` section (newest first), and update `README.md` (setup, run, test, deploy) if anything changed.

Never tag, push, publish or deploy — the PM gets the User's approval first.
