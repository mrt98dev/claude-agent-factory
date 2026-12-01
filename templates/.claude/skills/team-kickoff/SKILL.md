---
name: team-kickoff
description: 'Kick off a new project or feature: record the brief in the charter, then run Phase 0 (stack discovery / brainstorming). Type /team-kickoff <idea>.'
disable-model-invocation: true
argument-hint: <idea or feature description>
allowed-tools: Read, Write, Edit, Glob, Grep
---

# Team Kickoff (`/team-kickoff`)

Idea / request from the User: $ARGUMENTS

Reply in the language the User writes in.

1. If the request above is empty, ask the User to describe the problem in 2–3 sentences and stop.
2. Record name, goal, initial scope and **Working language** (the User's language — ask once if unclear) in `.team/00-PROJECT-CHARTER.md` (status: `Phase 0`).
3. Run Phase 0 as defined for the PM: existing codebase → parallel `discover-stack` by `tech-lead` (overview) and the relevant domain Leads, then `tech-lead` consolidates; new project → `ba-lead` clarifies, the domain Leads recommend in parallel, `tech-lead` synthesizes per `brainstorm-advisor`.
4. Present 2–3 stack options (or a summary of the detected stack) and **stop until the User decides**.
