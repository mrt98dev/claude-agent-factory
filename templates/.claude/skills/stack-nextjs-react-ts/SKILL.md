---
name: stack-nextjs-react-ts
description: 'Team conventions for Next.js + React + TypeScript: strict types, separating data/logic from UI, complete UI states, validation and verification. Fallback when the official nextjs pack is not installed.'
allowed-tools: Read, Write, Edit, Glob, Grep, Bash
---

# Next.js + React + TypeScript conventions (fallback)

Prefer the official `nextjs` pack (`skills add nextjs`) when available; these are the team's minimum rules.

- **Strict TypeScript:** no `any`; type props, API payloads/responses and state; never ignore type errors in the build.
- **Separate logic from UI:** keep data fetching, state and business logic out of presentational components.
- **Complete UI states:** every screen/form/list handles `loading`, `empty`, `error`, `success`; disable submit while pending.
- **Validation & security:** validate on client and server/route handler; no secrets in client bundles; no `dangerouslySetInnerHTML` without sanitizing.
- **Verify:** type-check, lint and build/test before handover.
