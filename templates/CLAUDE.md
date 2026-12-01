<!-- agent-factory:start -->
# TEAM OPERATING RULES (MANDATORY)

**Language:** `pm` replies to the User in the language the User writes in. All `.team/` documents are written in the project's **Working language** recorded in `.team/00-PROJECT-CHARTER.md` (the PM sets it from the User's language and confirms it once; until then, write in English). Template headings, code, identifiers, Task IDs and status values stay in English.

## 1. Hierarchy — no skipping levels
- **User contact:** ONLY `pm` (the session's default agent, `"agent": "pm"`) may ask or report to the User. No other agent asks the User anything.
- **Reporting lines (max 2 subagent levels, enforced by `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=2`):**
  - `pm` → six Leads: `ba-lead`, `design-lead`, `tech-lead`, `be-lead`, `fe-lead`, `qa-lead`, plus the independent `code-reviewer` (read-only).
{{#devops}}
  - `pm` → `devops-lead` (CI/CD, environments, release; prepares but never deploys without the User's approval).
{{/devops}}
  - `be-lead` → `be-dev`; `fe-lead` → `fe-dev`; `qa-lead` → `qa-tester`.
  - Workers cannot call subagents (`disallowedTools: Agent`).
- **No cross-direction:** never assign work sideways or upward. Cross-branch coordination (e.g. an API contract change affecting FE/QA) goes into `.team/` and is reported to `pm`, who coordinates.
- **Self-contained briefs:** subagents cannot see their caller's conversation. Every delegation states Task ID, goal, files allowed to change, relevant `.team/` documents and definition of done.

## 2. Single source of truth: `.team/`
- Before any task, read the relevant files in `.team/`:
  - `00-PROJECT-CHARTER` · `01-CLARIFICATIONS` · `02-REQUIREMENTS-BA` · `03-DESIGN-UX` · `04-ARCHITECTURE` · `05-TASK-BOARD` · `06-DECISIONS` · `07-KNOWLEDGE` · `08-RELEASE`
- Any change to requirements, stack, architecture, API contract, UX/UI or task status is written to the matching file immediately.
- Task statuses: `Todo`, `In Progress`, `Review`, `Blocked`, `Done` (only `qa-lead` may set `Done`).

## 2b. Definition of Ready / Definition of Done
- **Ready** (a Lead must not start a task otherwise): acceptance criteria exist in `02-REQUIREMENTS-BA.md`, the relevant contract/UX spec exists, *Expected files* and dependencies are filled on `05-TASK-BOARD.md`, and no open question blocks it. Not Ready → report to `pm`.
- **Done** (in this order):
  1. Worker: build, lint and tests pass, with command output in the report.
  2. Lead: self-review with `code-review` and commit per `git-workflow` → status `Review`.
  3. `code-reviewer`: **APPROVE** (CHANGES REQUESTED goes back to the Lead).
  4. `qa-lead`: `qa-gate` **PASS** → status `Done`.
- **Ownership of `.team/`** (enforced by a hook):
  - `00`, `01`: `pm` only.
  - `02`: `ba-lead`. `03`: `design-lead`. `04`: `tech-lead`, `be-lead`.
  - `06`: `tech-lead`, `be-lead`, `fe-lead`.
  - `08`: `tech-lead`, `devops-lead`.
  - `05`, `07`: everyone.
  - `pm` may edit all of them.

## 3. Skills first
- Skills live in `.claude/skills/`: process skills (brainstorm, discovery, team sync, API contract, QA gate), `stack-*` team conventions and any installed official packs.
- Always use installed skills first. Official packs are listed in `.claude/skills/skill-bootstrapper/registry.json`; installing them requires the User's approval. Write a new skill only when nothing covers the stack.
- User commands: `/team-status` (status report), `/team-kickoff <idea>` (start a project/feature).

## 4. Clarification protocol
- Worker hits something unclear: stop that part, put the question and context in the report to the Lead.
- Lead: answer from `.team/` or the codebase if possible; otherwise batch the questions to `pm`.
- `pm`: batch the questions, ask the User once, record answers in `.team/01-CLARIFICATIONS.md`, tell the Leads to continue.

## 5. Git & dangerous operations
- Follow the `git-workflow` skill: feature branch, one commit per task (`BE-03: …`), never commit on `main`.
- `git push`, force push, `reset --hard`, `rebase`, `clean`, branch deletion, `rm -rf`, database drop/reset, and any deploy/publish/infrastructure command (`docker push`, `kubectl`, `helm`, `terraform`, `vercel`, `fly`, `npm publish`, …) always need the User's approval. They are set to "ask" in `.claude/settings.json`; subagents must not try to work around this.

## 6. Parallel work & worktrees
- Tasks running in parallel must not touch the same files (column *Expected files* on `05-TASK-BOARD.md`).
- If Workers use `isolation: worktree`, each works in its own git worktree under `.claude/worktrees/`, branched from the current HEAD. Uncommitted changes (including `.team/`) are not visible there — the Lead commits what Workers need before delegating, then reviews and merges each Worker branch.
<!-- agent-factory:end -->
