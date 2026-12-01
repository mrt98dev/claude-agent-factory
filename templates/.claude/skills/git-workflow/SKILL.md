---
name: git-workflow
description: 'Team git rules: feature branch per delivery, one commit per task with the Task ID, how Leads merge Worker worktree branches, conflict handling, and the operations that always need the User''s approval (push, force, history rewrite, destructive cleanup).'
allowed-tools: Read, Glob, Grep, Bash
---

# Git Workflow

## Branches
- Never commit directly on `main`/`master`. At the start of Phase 2 the Lead creates (or reuses) a feature branch: `feature/<short-slug>`.
- Check `git status` before starting; never start work on a dirty tree you don't understand — report it instead.

## Commits
- One logical commit per task: `<TASK-ID>: <imperative summary>` — e.g. `BE-03: add order cancellation endpoint`.
- Commit only files in the task's scope. Never commit `.env`, secrets, build output or `.claude/worktrees/`.
- **Shared checkout (default):** Workers do not commit; the Lead reviews and commits each task.
- **Worktree mode (`isolation: worktree`):** each Worker commits its task in its own worktree branch; the Lead merges.

## Lead: before delegating in worktree mode
- Worktrees branch from the current HEAD, so commit the `.team/` updates and any code the Workers depend on first.

## Lead: merging Worker branches
1. Review the branch: `git log --oneline <feature>..<worker-branch>` and `git diff <feature>...<worker-branch>`.
2. Merge into the feature branch: `git merge --no-ff <worker-branch>`.
3. On conflicts: resolve them preserving both tasks' intent, re-run the standard lint/test commands, and mention the conflict in the report. If the intent is unclear, abort (`git merge --abort`) and escalate to the PM.
4. Leave Worker branches/worktrees in place; cleanup happens after QA PASS.

## Always ask the User first (via PM)
`git push`, any force push, `git reset --hard`, `git rebase`, `git clean`, deleting branches, rewriting history, dropping/resetting databases. These are also set to "ask" in `.claude/settings.json`.
