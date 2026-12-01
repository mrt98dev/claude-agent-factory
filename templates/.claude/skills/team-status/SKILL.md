---
name: team-status
description: 'Quick project status from .team/: current phase, tasks by status, blocked work, questions waiting for the User and the next step. Type /team-status.'
disable-model-invocation: true
allowed-tools: Read, Glob, Grep
---

# Team Status (`/team-status`)

Read-only — do not change any file. Answer in the language the User writes in.

1. Read all of `.team/`.
2. Report using this outline:
   - **Phase:** 0 Discovery / 1 Analysis & Design / 2 Delivery / 3 Acceptance.
   - **Stack & skills in use** (from `04-ARCHITECTURE.md`).
   - **Tasks:** counts by `Todo / In Progress / Review / Blocked / Done`; list `Blocked` tasks with the reason.
   - **Questions waiting for the User** (from `01-CLARIFICATIONS.md`).
   - **Recommended next step:** 1–3 bullets naming the Lead to delegate to.
