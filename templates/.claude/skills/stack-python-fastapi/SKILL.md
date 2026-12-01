---
name: stack-python-fastapi
description: 'Team conventions for Python / FastAPI: router/service/schema layering, Pydantic validation, async DB sessions, error handling and testing.'
allowed-tools: Read, Write, Edit, Glob, Grep, Bash
---

# Python & FastAPI conventions

Applies to API/backend services on Python and FastAPI.

- **Schemas:** separate Pydantic models for request input and response output; never return raw DB models with sensitive fields.
- **Layering & DI:** routers, service layer and data access separated; dependency injection for DB session, auth and settings.
- **Async & resources:** no blocking I/O inside `async def`; manage sessions/connections properly; transactions for multi-step writes.
- **Verify:** `pytest` plus the project's lint/type-check (ruff, mypy/pyright) before reporting.
