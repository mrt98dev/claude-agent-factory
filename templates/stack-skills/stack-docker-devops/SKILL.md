---
name: stack-docker-devops
description: 'Team conventions for Dockerfiles (multi-stage), docker-compose, environment variables, healthchecks, reverse proxy and safe deployment.'
allowed-tools: Read, Write, Edit, Glob, Grep, Bash
---

# Docker & DevOps conventions

Applies to containerization, local/staging/production environments and deployment automation.

- **Small, safe images:** multi-stage builds where useful, pinned image tags, non-root user, `.dockerignore` excludes secrets and build artifacts.
- **Config & secrets:** configuration via environment variables; `.env.example` is the template, never commit real secrets; declare `healthcheck` and a sensible restart policy.
- **Data & network:** persistent volumes for databases/uploads; isolate internal networks between services.
- **Verify:** `docker compose config` and a real build/start of the services before reporting.
