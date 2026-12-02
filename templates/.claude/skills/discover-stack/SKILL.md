---
name: discover-stack
description: 'Scan the repository for ONE domain (overview, backend, frontend/mobile, testing, CI/deploy) and return a Discovery report: stack, structure, conventions, commands, risks and matching skills. Each Lead covers its own domain; tech-lead consolidates.'
allowed-tools: Read, Glob, Grep, Bash
---

# Discover Stack

Use in Phase 0. Each Lead runs it **only for the domain in their brief**; `tech-lead` then consolidates all reports.

## Domain scope
| Lead | Look at |
| :--- | :--- |
| `tech-lead` (overview) | Languages & versions, monorepo/workspaces layout, shared tooling (`package.json` workspaces, `turbo.json`, `nx.json`, `Makefile`), `.env.example`, overall architecture style |
| `be-lead` | Backend framework, module layout, ORM & database (`prisma/schema.prisma`, migrations), cache/queue, auth, API style (REST/GraphQL/RPC), error handling conventions |
| `fe-lead` | Web/mobile framework, routing, state management, UI library/design system, data fetching, build tooling, i18n |
| `qa-lead` | Test frameworks and layout (unit/integration/E2E), coverage, fixtures/seed data, how tests run locally and in CI, flaky areas |
| `devops-lead` | CI workflows, Dockerfiles/compose, environments, deploy targets, secrets handling |

## Steps
{{#gitnexus}}
0. **Large repo (≈300+ source files) or monorepo:** apply `code-graph` first — `query` the main concepts and read the processes resource to map modules and execution flows, then confirm with a few files.
{{/gitnexus}}
1. Read the manifests and config for your domain: `package.json`, `composer.json`, `pubspec.yaml`, `pyproject.toml`, `requirements.txt`, `go.mod`, `Cargo.toml`, `pom.xml`, `build.gradle`, `Dockerfile`, `docker-compose.yml`, `.github/workflows/*`, etc. Sample 2–3 representative source files to learn real conventions — do not guess from file names.
2. Run read-only commands to confirm versions and commands where cheap (`node -v`, `npm run` to list scripts, `php artisan --version`). Never install anything.
3. Match against `.claude/skills/` and the packs in `.claude/skills/skill-bootstrapper/registry.json` (each pack's `match` keywords).

## Discovery report (return this to the PM)
- **Domain:** …
- **Stack & versions:** …
- **Structure & conventions:** key folders, patterns, naming, error handling (with file examples)
- **Commands:** install / dev / lint / test / build as actually defined
- **Risks & debt:** outdated or vulnerable deps, missing tests, inconsistencies
- **Skills:** installed skills that apply; registry packs worth installing
- **Open questions for the User**

`tech-lead` consolidation: merge all reports into `.team/04-ARCHITECTURE.md` (*Tech Stack*, *Standard commands*, *Architecture & folder structure*, *Skills in use*), resolve or flag contradictions between domains, and list recommended packs that are not installed yet.
