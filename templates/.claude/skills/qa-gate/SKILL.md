---
name: qa-gate
description: 'Testing, quality review, edge cases and acceptance checks against the requirements before reporting completion to the PM.'
allowed-tools: Read, Write, Edit, Glob, Grep, Bash
---

# QA Gate

Use in the testing and acceptance phase.

## Steps
0. Only accept tasks whose Notes column shows `code-reviewer` APPROVE; otherwise report back to the PM.
1. Check every requirement and acceptance criterion in `.team/02-REQUIREMENTS-BA.md` and every decision in `.team/01-CLARIFICATIONS.md`.
2. Cover the happy path, error paths and edge data (empty, null, max length, unauthorized, duplicates, concurrency) and verify compliance with the contract in `.team/04-ARCHITECTURE.md`.
3. Run the project's test / lint / build commands (from *Standard commands*) and record the actual output — evidence before claims.
4. Verdict **PASS** only when no Critical/Major bug remains open. Otherwise **FAIL** with full reproduction steps so the PM can route fixes to the right branch.
5. On PASS, move the verified tasks to `Done` on `.team/05-TASK-BOARD.md`.
