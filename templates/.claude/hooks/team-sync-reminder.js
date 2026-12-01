#!/usr/bin/env node
// PostToolUse hook (Edit|Write): remind agents to sync .team/ after editing a "contract-like" file (schema,
// migration, route, API, env template...). Reminds once per file per session to avoid noise.
const fs = require('fs');
const os = require('os');
const path = require('path');

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let input = {};
  try {
    input = JSON.parse(raw || '{}');
  } catch {
    process.exit(0);
  }
  const file = (input.tool_input && input.tool_input.file_path) || '';
  if (!file || file.includes(`${path.sep}.team${path.sep}`)) process.exit(0);

  const contractLike =
    /(schema|migration|migrations|prisma|routes?|controller|api|openapi|swagger|graphql|proto|dto|\.env\.example|docker-compose|package\.json|composer\.json|pubspec\.yaml|pyproject\.toml)/i;
  if (!contractLike.test(file)) process.exit(0);

  const marker = path.join(os.tmpdir(), `agent-factory-sync-${input.session_id || 'x'}.json`);
  let seen = [];
  try {
    seen = JSON.parse(fs.readFileSync(marker, 'utf8'));
  } catch {}
  if (seen.includes(file)) process.exit(0);
  seen.push(file);
  try {
    fs.writeFileSync(marker, JSON.stringify(seen));
  } catch {}

  const out = {
    hookSpecificOutput: {
      hookEventName: 'PostToolUse',
      additionalContext: `[Team Sync] You just edited ${path.basename(file)} (a contract-like file). If this changes the API/schema/stack, update .team/04-ARCHITECTURE.md and .team/05-TASK-BOARD.md and tell your Lead/PM.`,
    },
  };
  process.stdout.write(JSON.stringify(out));
});
