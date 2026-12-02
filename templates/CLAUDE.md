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
- **Model per task:** whoever delegates picks the model for that task with the `model-routing` skill (light → haiku, standard → sonnet, hard/risky → opus, within the project's floor/ceiling) and passes it as the Agent tool's `model`; the agent file's `model:` is only a default.
- **Self-contained briefs:** subagents cannot see their caller's conversation. Every delegation states Task ID, goal, files allowed to change, relevant `.team/` documents and definition of done.

## 2. Single source of truth: `.team/`
- Before any task, read the `.team/` files your role needs (not all of them):
  - `00-PROJECT-CHARTER` · `01-CLARIFICATIONS` · `02-REQUIREMENTS-BA` · `03-DESIGN-UX` · `04-ARCHITECTURE` · `05-TASK-BOARD` · `06-DECISIONS` · `07-KNOWLEDGE` · `08-RELEASE`
- Any change to requirements, stack, architecture, API contract, UX/UI or task status is written to the matching file immediately.
- **Versioned documents (00, 01, 02, 03, 04, 06, 08):** never change one silently.
  1. Bump the header line `> **Version:** x.y · **Updated:** <date> · **By:** <agent>` — minor (`1.2 → 1.3`) for an edit, major (`1.3 → 2.0`) when scope, stack, API/data contract or acceptance criteria change.
  2. Add one row at the top of `.team/CHANGELOG.md`: date · document · new version · who · what changed and why · Task/Q/ADR ref.
  3. Edit the current text in place (keep documents lean): the previous version is saved automatically to `.team/history/<doc>/` by a hook, which also reminds you if 1 or 2 is missing. Never edit `.team/history/`.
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

## 2c. Context budget (tokens are the team's main cost)
- **Read narrowly:** open only the files/sections your task needs; use Grep for a Task ID, story ID or heading instead of reading a whole large file. Don't re-read what the brief already quotes.
- **Brief with excerpts:** when delegating, paste the relevant contract snippet, acceptance criteria and file list into the brief so the receiver doesn't have to search.
- **Report short:** Leads ≤ 250 words, Workers ≤ 200 words. Long output (logs, full test results, designs) goes into files; the report gives paths. Every report lands in the PM's long-running context.
- **Keep `.team/` lean:** when `05-TASK-BOARD.md` has more than ~30 `Done` rows, `qa-lead` moves them to `.team/archive/05-TASK-ARCHIVE.md`. Replace outdated text instead of appending history (ADRs are the exception).
- **Fast lane:** small changes (≤ ~3 files, no contract/schema/dependency change, no security impact) skip Phase 0/1 ceremony: `pm` → one Lead, who does it alone or with one Worker → `qa-lead` quick check. Use `/team-quick <change>`.

## 3. Skills first
- Skills live in `.claude/skills/`: process skills (brainstorm, discovery, team sync, API contract, QA gate) plus stack skills installed after the stack is decided, and any installed official packs.
- Always use installed skills first. No stack skill is preinstalled: once the stack is decided, `tech-lead` installs what is needed with `skill-bootstrapper` (registry packs, then the most-installed fitting skill found on skills.sh via `find-skills`) — automatically, pinned to a commit, when it has ≥ 1,000 installs and either no executable files or a reputable owner (`autoInstall.trustedOwners`). Anything else needs the User's approval (`skills add-any` and `npx skills add` are set to "ask"). Write a new skill only when nothing covers the need.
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
