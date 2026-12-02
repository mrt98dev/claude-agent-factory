---
name: code-graph
description: 'Use the GitNexus code knowledge graph (mcp__gitnexus__* tools) for impact analysis and navigation: before changing shared code or an API/schema, when reviewing a diff that spans several files or modules, when exploring a large or unfamiliar repository, or when tracing a bug across modules. Skip it for small repos and single-file changes.'
allowed-tools: Read, Glob, Grep, Bash
---

# Code Graph (GitNexus)

The project has a code knowledge graph (calls, imports, dependencies, execution flows) served by the `gitnexus` MCP server. It answers "what breaks if I change this?" far more reliably than Grep.

## When to use it (automatic triggers)
Use it **without being asked** when any of these is true:
- **Review:** the diff touches more than ~3 files, more than one module, a shared utility, an exported API, or a schema/migration → run `detect_changes` on the diff, then `impact` on the changed public symbols.
- **Before changing shared code:** renaming or changing the signature of anything used outside its file → `impact` first; list the affected callers in the brief/report.
- **Discovery of a large repo** (roughly 300+ source files, or a monorepo) → `query` for the main concepts and the `gitnexus://repo/{name}/processes` resource for execution flows, instead of reading folders one by one.
- **Cross-module debugging:** a failure whose cause is not in the file where it shows → `trace` from the entry point to the failing symbol, `context` on suspicious symbols.

Do **not** use it for one-file fixes, copy changes, config tweaks or new isolated files: Grep/Read are cheaper.

## Steps
1. **Available?** If no `mcp__gitnexus__*` tool exists in this session, say so in one line and fall back to Grep/Read.
2. **Fresh?** The SessionStart summary says whether the index is missing or stale. If it is, re-index from the **project root** (not from a worktree) before relying on results:
   `npx -y gitnexus@{{GITNEXUS_VERSION}} analyze --skip-agents-md --skip-skills`
   Always keep both `--skip-…` flags: without them GitNexus rewrites `CLAUDE.md`/`AGENTS.md` and installs its own skills.
3. **Query narrowly:** `detect_changes` (diff → affected processes), `impact` (blast radius of a symbol, with depth/confidence), `context` (callers, callees, imports of one symbol), `trace` (path between two symbols), `query` (find code by concept). Avoid `cypher` unless the others can't answer. Never use `rename` — edits go through the normal Worker flow.
4. **Report compactly:** summarize the result as a short list (`symbol → affected files/processes, risk`). Do not paste raw graph output into reports; it lands in the PM's context.

## Limits
- The index reflects the last `analyze`; uncommitted edits and Worker worktrees are not in it.
- Results are evidence, not proof: confirm a risky finding by reading the code.
