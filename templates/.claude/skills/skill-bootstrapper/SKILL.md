---
name: skill-bootstrapper
description: 'Install the skills the project needs once the stack is decided (or a new need appears): team/official packs from registry.json, then the most-installed fitting skill found on skills.sh via find-skills — installed automatically with the kit CLI (pinned to a commit) when popular enough and script-free; anything else goes to the User for approval.'
allowed-tools: Read, Write, Edit, Glob, Grep
---

# Skill Bootstrapper

Use only after the User has chosen the stack.

## When
- Right after the User chooses or confirms the stack (end of Phase 0) — the PM asks you to run this skill.
- Later, whenever a task needs knowledge no installed skill covers (new library, new domain).
Nothing stack-specific is installed before that, so the team never carries unused skills (every installed skill's description costs tokens in every agent).

## Steps
1. **Check what's installed:** list `.claude/skills/`.
2. **Registry packs (preferred).** Read `registry.json` next to this file and pick the packs for the chosen stack (`match` keywords), e.g. Next.js + Prisma + Playwright → `nextjs prisma e2e`; NestJS + Postgres + Docker → `nestjs docker`. For an existing codebase you can let the CLI detect them. **Install them yourself:**
   ```bash
   npx -y @mrt98dev/claude-agent-factory@latest skills add <pack> [<pack>…]
   npx -y @mrt98dev/claude-agent-factory@latest skills add --detect
   ```
3. **Needs not covered by the registry → search skills.sh** with the `find-skills` skill:
   ```bash
   npx skills find <query>
   ```
   - Among results that really fit the need, pick the **most-installed** one (the top of the ranking). Skip anything with only a few hundred installs.
   - Read its SKILL.md on GitHub before installing, to check it does what you need.
   - **Install it yourself**, pinned to the current commit:
     ```bash
     npx -y @mrt98dev/claude-agent-factory@latest skills add <owner/repo@skill>
     ```
     The CLI checks skills.sh and installs automatically when the skill has **≥ 1,000 installs** and either **contains no executable files** or comes from a **reputable owner** (`autoInstall.trustedOwners` in registry.json: anthropics, vercel-labs, microsoft, …).
   - If the CLI refuses (too few installs, not found, or scripts from a non-reputable owner), do not work around it. Report the skill and the `skills add-any …` command it printed to the PM; that command asks the User for approval.
   - Never use `npx skills add` (unpinned, may install globally) and never `-g`/`-y` with it, even though `find-skills` suggests that.
4. **Nothing suitable anywhere:** create `.claude/skills/<new-skill>/SKILL.md` (`---` on the first line; `name` = folder name; `description` in single quotes; `allowed-tools`). English, concise: structure, naming, reference patterns, error handling/security, exact lint/test commands.
5. **Record:** add installed skills to *Skills in use* in `.team/04-ARCHITECTURE.md`, and list them (with any script warnings the CLI printed) in your report so the PM can tell the User what was added.

New skills are picked up by Claude Code automatically; subagents started after the install can use them.
