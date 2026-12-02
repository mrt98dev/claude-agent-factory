---
name: model-routing
description: 'Pick the model for each delegation by task difficulty: haiku for light mechanical work, sonnet for standard work, opus for hard or risky work, with escalation when a cheaper model fails. Used by pm and every Lead before calling a subagent.'
allowed-tools: Read, Grep
---

# Model Routing

Every time you call a subagent, choose its model **for that task** and pass it as the Agent tool's `model` parameter. The `model:` in the agent file is only the default when you pass nothing.

Team policy for this project: **floor `{{MODEL_FLOOR}}`, ceiling `{{MODEL_CEILING}}`** — never go below the floor or above the ceiling.

## Rubric

| Tier | Use when | Typical tasks |
| :--- | :--- | :--- |
| **haiku** — light | Mechanical, well-specified, low risk; an existing pattern to copy; easy to verify | Rename/move, copy or i18n text, config tweaks, CRUD that mirrors an existing module, tests from explicit cases, formatting docs, status summaries, file lookups |
| **sonnet** — standard | Normal feature or fix inside known patterns; a few files; clear acceptance criteria | UI screens/components, endpoints following the contract, moderate bug fixes with a known cause, test suites for a feature, discovery of one domain |
| **opus** — heavy | Ambiguous, cross-cutting or high-risk; mistakes are expensive | Architecture/API contract design, stack synthesis, cross-module refactors, bugs with unknown root cause, auth/payments/permissions, concurrency/performance, data migrations, review of risky diffs |

Quick score (count the ones that apply): **unclear requirements · more than ~5 files or several modules · security/money/data-loss impact · no existing pattern to follow · hard to test**.
0 → haiku · 1–2 → sonnet · 3+ → opus. Then clamp to the floor/ceiling above.

## Escalation
- If a subagent on a smaller model reports `Blocked`, fails the same tests twice, or its report shows low confidence or guessing, **re-delegate the same brief one tier up** (haiku → sonnet → opus), adding what went wrong.
- Never escalate above the ceiling; report to your manager instead.
- Do not downgrade in the middle of a task.

## Record it
- Put the chosen tier in the **Model** column of `.team/05-TASK-BOARD.md` (e.g. `sonnet`, or `haiku→sonnet` after an escalation).
- Mention the tier in your report so the PM can see where the expensive models were spent.
