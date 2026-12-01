---
name: stack-nodejs-nestjs-pg
description: 'Team conventions for Node.js (NestJS / Express / Fastify) with PostgreSQL: module/controller/service layering, DTO validation, transactions, auth, error handling and testing.'
allowed-tools: Read, Write, Edit, Glob, Grep, Bash
---

# Node.js / NestJS / PostgreSQL conventions

Applies to backend services on Node.js and PostgreSQL. If Prisma is used, also install the official `prisma` pack.

- **Layering:** controller (HTTP in/out), service (business), repository/data layer (DB), DTO/schema validation.
- **PostgreSQL:** index frequently filtered columns and foreign keys; wrap multi-table writes in a transaction; map constraint violations to clear errors.
- **API & errors:** consistent HTTP status codes and error shape, access control on every route, no stack traces in production responses.
- **Verify:** build, lint and unit/integration tests of the module before finishing.
