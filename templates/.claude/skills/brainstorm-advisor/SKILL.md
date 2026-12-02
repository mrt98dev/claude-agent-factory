---
name: brainstorm-advisor
description: 'Team brainstorming for a new project: domain Leads each recommend options for their domain, tech-lead synthesizes 2–3 coherent full-stack options (preferring stacks with installed or official skills), the PM presents them for the User to choose.'
allowed-tools: Read, Write, Edit, Glob, Grep
---

# Brainstorm & Tech-Stack Advisor

Use when the project is new, has no stack yet, or the User wants ideas. The proposal is a **team effort**: each domain Lead recommends for its own domain, `tech-lead` synthesizes, the PM presents, the User decides.

## Roles
| Who | Contribution |
| :--- | :--- |
| `ba-lead` | Problem statement, user groups, target platforms, must-have features, non-functional needs (realtime, offline, security/compliance, scale), budget and deadline |
| `design-lead` | Platform and UX constraints (web vs native, design system, accessibility) |
| `be-lead` | Backend language/framework, database, auth, integration options |
| `fe-lead` | Web/mobile framework, UI library, state & data fetching options |
| `qa-lead` | Testability and test tooling for each candidate |
| `devops-lead` (if installed) | Hosting, CI/CD, running cost and operations burden |
| `tech-lead` | Cross-cutting concerns, then synthesis of full-stack options |

## Domain recommendation (each domain Lead returns this)
- 2–3 candidates for your domain, each with: **fit with the constraints**, **pros**, **cons / risks**, **team-skill and hiring considerations**, **installed skill or registry pack that covers it**.
- Your preferred candidate and why.
- Questions that would change your recommendation.

## Synthesis (`tech-lead`)
1. Inventory skill coverage: the packs in `.claude/skills/skill-bootstrapper/registry.json` (team packs and official packs — installed only after the decision) and, for anything missing, a quick `npx skills find <stack>` via `find-skills`.
2. Combine the domain recommendations into **2–3 coherent full-stack options** (choices must work together). Verify current stable versions and known issues with WebSearch/WebFetch.
3. For each option: **Stack**, **Best when**, **Pros**, **Cons / trade-offs**, **Cost & delivery speed**, **Skills/packs it would use**, **Which Leads preferred it**.
4. Recommend one, and say plainly where Leads disagreed.

## Decision
The PM presents the options and **waits for the User's decision** — no agent decides on the User's behalf. After the choice: record it in `.team/04-ARCHITECTURE.md`, add an ADR to `.team/06-DECISIONS.md`, update `.team/00-PROJECT-CHARTER.md`.
