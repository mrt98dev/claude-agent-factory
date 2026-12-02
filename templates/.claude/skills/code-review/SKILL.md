---
name: code-review
description: 'Checklist and severity rules for reviewing a diff: correctness against acceptance criteria, API contract, security (OWASP), data integrity, error handling, tests and maintainability. Used by code-reviewer, and by Leads for self-review before reporting Review.'
allowed-tools: Read, Glob, Grep, Bash
---

# Code Review

## Scope
Review only the diff under review plus the code it directly touches. Get it with `git diff <base>...<head>` or `git show <commit>`.

{{#gitnexus}}
## Impact first (code graph)
If the diff touches more than ~3 files, more than one module, a shared utility, an exported API or a schema, apply `code-graph` before the checklist: `detect_changes` for the diff, `impact` for changed public symbols. Every affected caller outside the diff that is not updated or covered by tests is at least **Major**.

{{/gitnexus}}
## Checklist
1. **Correctness:** every acceptance criterion of the task is met; edge cases (empty, null, max length, duplicates, concurrency, time zones) handled; no dead or debug code left.
2. **Contract:** endpoints, payloads, status codes and error shapes match `.team/04-ARCHITECTURE.md`. Undocumented contract change = Blocker.
3. **Security:**
   - Authentication on every protected route, authorization checked per resource (no IDOR).
   - Input validated server-side; no SQL/NoSQL/command injection (parameterized queries only); output encoded (XSS); no SSRF via user-supplied URLs.
   - No secrets, tokens or credentials in code, logs or client bundles; `.env` not committed.
   - New dependencies: well known, maintained, pinned; no unnecessary ones.
4. **Data:** multi-step writes in a transaction; migrations reversible and safe on existing data; indexes for new query patterns; no N+1.
5. **Errors & logging:** errors handled and mapped to the standard error shape; no stack traces to clients; no sensitive data in logs.
6. **Tests:** new behavior has tests that would fail without the change; tests are deterministic; the standard test/lint commands pass.
7. **Maintainability:** follows the stack skill conventions and existing patterns; no duplicated logic; names are clear.

## Severity
- **Blocker:** wrong behavior, security hole, data loss risk, broken contract or failing build/tests.
- **Major:** missing tests for new logic, unhandled error path, performance problem likely in production.
- **Minor:** maintainability issue worth fixing now.
- **Nit:** optional polish (keep these few).

## Verdict
- **APPROVE** when there is no Blocker or Major finding.
- Otherwise **CHANGES REQUESTED**, listing exactly what must change.
