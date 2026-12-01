---
name: skill-bootstrapper
description: 'After the stack is chosen: recommend official skill packs from registry.json (with the exact install command for the User to approve), or draft a new SKILL.md when no installed or official skill covers the stack.'
allowed-tools: Read, Write, Edit, Glob, Grep
---

# Skill Bootstrapper

Use only after the User has chosen the stack.

## Steps
1. List `.claude/skills/` to confirm what is already installed.
2. Read `registry.json` next to this file. For each pack whose `match` keywords fit the chosen stack and that is not installed yet, recommend it to the PM with:
   - pack id, tier (`official` / `community`), source repo, license, and which skills it installs,
   - warnings for packs containing scripts (`hasScripts: true`),
   - the exact command for the **User** to run: `init-agents skills add <pack>` (or `npx github:<owner>/claude-agent-factory skills add <pack>` if the CLI is not installed globally).
   Never install third-party skills yourself — the User must approve and run the command.
3. Only if neither an installed skill nor a registry pack covers the stack: create `.claude/skills/<new-skill>/SKILL.md`:
   - `---` must be the very first line; frontmatter has `name` (same as the folder), `description` in single quotes, `allowed-tools`.
   - Write it in English. Cover folder structure, naming, reference patterns, error handling/security and the exact lint/test commands. Keep it concise — do not restate what the model already knows.
4. Add the new or installed skills to the *Skills in use* section of `.team/04-ARCHITECTURE.md`.
