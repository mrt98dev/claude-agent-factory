#!/usr/bin/env node
// SessionStart hook: summarize .team/ so the PM has context as soon as the session opens.
// SessionStart stdout is added to the session context by Claude Code.
// Works with both the English and the Vietnamese .team/ templates.
const fs = require('fs');
const path = require('path');

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const teamDir = path.join(root, '.team');

function read(name) {
  try {
    return fs.readFileSync(path.join(teamDir, name), 'utf8');
  } catch {
    return '';
  }
}

// Parse the first markdown table into objects keyed by column header.
function table(md) {
  const lines = md.split('\n').filter((l) => l.trim().startsWith('|'));
  if (lines.length < 2) return [];
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const header = cells(lines[0]);
  return lines
    .slice(1)
    .filter((l) => !/^\|\s*:?-/.test(l.trim()))
    .map((l) => Object.fromEntries(cells(l).map((c, i) => [header[i], c])));
}
const col = (row, re) => {
  const k = Object.keys(row).find((h) => re.test(h));
  return k ? row[k] : '';
};

if (!fs.existsSync(teamDir)) process.exit(0);

const charter = read('00-PROJECT-CHARTER.md');
const status = (charter.match(/\*\*(?:Status|Trạng thái):\*\*\s*(.+)/) || [])[1] || 'unknown';

const isSample = (r) => Object.values(r).some((v) => /\((?:Sample|Mẫu)\)/.test(v));
const openQuestions = table(read('01-CLARIFICATIONS.md')).filter(
  (r) => !isSample(r) && /waiting|pending|chờ|^$/i.test(col(r, /answer|trả lời/i))
);

const tasks = table(read('05-TASK-BOARD.md')).filter((r) => {
  const id = col(r, /task id/i);
  return id && id !== '-';
});
const byState = {};
for (const t of tasks) {
  const s = col(t, /status|trạng thái/i) || '?';
  byState[s] = (byState[s] || 0) + 1;
}

const langField = ((charter.match(/\*\*Working language:\*\*\s*(.+)/) || [])[1] || '').trim();
const workingLang = !langField || /^\(TBD/i.test(langField) ? null : langField;

const lines = [
  '[Agent Factory] .team/ status at session start:',
  `- Project: ${status}`,
  workingLang
    ? `- Working language for .team/ documents: ${workingLang}`
    : '- Working language: not set — detect it from the User\'s first message (ask once if unclear) and record it in .team/00-PROJECT-CHARTER.md.',
  `- Clarification questions waiting for the User: ${openQuestions.length}`,
  `- Tasks: ${tasks.length ? Object.entries(byState).map(([k, v]) => `${k}=${v}`).join(', ') : 'none yet'}`,
  ...codeGraphLine(),
  'PM: read .team/ before answering; if discovery has not been done yet, run Phase 0 (discover-stack / brainstorm-advisor).',
];
process.stdout.write(lines.join('\n') + '\n');

// GitNexus code graph status (only when the project enabled it in .mcp.json).
function codeGraphLine() {
  let mcp = '';
  try {
    mcp = fs.readFileSync(path.join(root, '.mcp.json'), 'utf8');
  } catch {
    return [];
  }
  if (!/"gitnexus"/.test(mcp)) return [];
  const dir = path.join(root, '.gitnexus');
  let indexed = 0;
  try {
    for (const f of fs.readdirSync(dir)) indexed = Math.max(indexed, fs.statSync(path.join(dir, f)).mtimeMs);
  } catch {
    return ['- Code graph: not indexed yet — tech-lead should run the analyze command from the code-graph skill before impact analysis.'];
  }
  let lastCommit = 0;
  try {
    const out = require('child_process').execFileSync('git', ['-C', root, 'log', '-1', '--format=%ct'], { encoding: 'utf8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] });
    lastCommit = parseInt(out.trim(), 10) * 1000 || 0;
  } catch {}
  if (lastCommit && lastCommit > indexed) return ['- Code graph: stale (commits after the last index) — re-index before relying on impact results (see code-graph skill).'];
  return ['- Code graph: indexed and up to date (code-graph skill).'];
}
