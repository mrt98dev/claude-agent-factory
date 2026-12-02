#!/usr/bin/env node
// Claude Code status line: one line under the prompt showing what the team is doing right now.
//   🏭 be-lead → be-dev×2 · fe-lead │ Review 2 · In Progress 1 │ ❓1 waiting │ 1.2M tok
// Runs locally, costs no model tokens. Data: .team/activity.jsonl and .team/05-TASK-BOARD.md.
const fs = require('fs');
const path = require('path');

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let input = {};
  try {
    input = JSON.parse(raw || '{}');
  } catch {}
  const root = process.env.CLAUDE_PROJECT_DIR || (input.workspace && input.workspace.project_dir) || input.cwd || process.cwd();
  const team = path.join(root, '.team');
  const parts = ['🏭 ' + (activeAgents(team) || 'idle')];
  const tasks = taskCounts(team);
  if (tasks) parts.push(tasks);
  const q = waitingQuestions(team);
  if (q) parts.push(`❓${q} waiting`);
  if (input.context_window && typeof input.context_window.used_percentage === 'number') parts.push(`ctx ${Math.round(input.context_window.used_percentage)}%`);
  process.stdout.write(parts.join(' │ '));
});

function tail(file, bytes = 64 * 1024) {
  try {
    const st = fs.statSync(file);
    const fd = fs.openSync(file, 'r');
    const len = Math.min(bytes, st.size);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, st.size - len);
    fs.closeSync(fd);
    return buf.toString('utf8').split('\n').slice(len < st.size ? 1 : 0);
  } catch {
    return [];
  }
}

// Agents with an open brief (brief without matching report) in the recent log.
function activeAgents(team) {
  const open = new Map(); // toolUseId → { from, to }
  for (const line of tail(path.join(team, 'activity.jsonl'))) {
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    if (e.type === 'brief' && e.toolUseId) open.set(e.toolUseId, e);
    if (e.type === 'report' && e.toolUseId) open.delete(e.toolUseId);
  }
  const byCaller = new Map();
  for (const e of open.values()) {
    if (!byCaller.has(e.from)) byCaller.set(e.from, []);
    byCaller.get(e.from).push(e.to);
  }
  const leads = (byCaller.get('pm') || []).map((lead) => {
    const workers = byCaller.get(lead) || [];
    if (!workers.length) return lead;
    const counts = workers.reduce((m, w) => ((m[w] = (m[w] || 0) + 1), m), {});
    return `${lead} → ${Object.entries(counts).map(([w, n]) => (n > 1 ? `${w}×${n}` : w)).join(', ')}`;
  });
  return leads.join(' · ');
}

function table(md) {
  const lines = md.split('\n').filter((l) => l.trim().startsWith('|'));
  if (lines.length < 2) return [];
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const header = cells(lines[0]);
  return lines.slice(1).filter((l) => !/^\|\s*:?-/.test(l.trim())).map((l) => Object.fromEntries(cells(l).map((c, i) => [header[i], c])));
}

function taskCounts(team) {
  let md = '';
  try {
    md = fs.readFileSync(path.join(team, '05-TASK-BOARD.md'), 'utf8');
  } catch {
    return '';
  }
  const counts = {};
  for (const r of table(md)) {
    if (!r['Task ID'] || r['Task ID'] === '-') continue;
    const s = r['Status'] || r['Trạng thái'] || '?';
    if (s === 'Done') continue;
    counts[s] = (counts[s] || 0) + 1;
  }
  return Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(' · ');
}

function waitingQuestions(team) {
  let md = '';
  try {
    md = fs.readFileSync(path.join(team, '01-CLARIFICATIONS.md'), 'utf8');
  } catch {
    return 0;
  }
  return table(md).filter((r) => {
    if (Object.values(r).some((v) => /\((?:Sample|Mẫu)\)/.test(v))) return false;
    const k = Object.keys(r).find((h) => /answer|trả lời/i.test(h));
    return k && /waiting|pending|chờ|^$/i.test(r[k]);
  }).length;
}
