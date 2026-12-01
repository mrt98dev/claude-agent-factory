---
name: api-contract
description: 'Standardize system architecture, data schema and API/interface contracts in .team/04-ARCHITECTURE.md so BE, FE and QA work against the same contract.'
allowed-tools: Read, Write, Edit, Glob, Grep
---

# API & Architecture Contract

Use when designing or changing the architecture or the interfaces between modules/services.

## Steps
1. Identify the main entities, relations and integrity constraints.
2. Define every endpoint / event / interface precisely:
   - Method & path / event name.
   - Request format (headers, params, query, body + validation rules).
   - Success response and a standard error shape with codes.
   - Authentication and authorization rules.
3. Fill the "Standard commands" table (install, dev, lint/type-check, test, build).
4. Write everything to `.team/04-ARCHITECTURE.md`. Any breaking change → add an ADR to `.team/06-DECISIONS.md` and tell the PM which branches (BE/FE/QA) are affected.
