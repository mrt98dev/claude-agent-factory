#!/usr/bin/env node
// Version history for .team/ documents (PreToolUse + PostToolUse on Edit|Write|MultiEdit).
//   Pre : before a versioned document changes, save the current file to .team/history/<doc>/
//         (one snapshot per burst of edits by the same agent) and remember its version.
//   Post: if the content changed, record it in .team/history/index.jsonl and the team activity log,
//         and remind the agent when the Version line was not bumped or CHANGELOG.md has no row for it.
// Versioned documents: 00, 01, 02, 03, 04, 06, 08. The task board (05) and knowledge (07) change
// too often to version; git keeps their history.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const VERSIONED = /^(00|01|02|03|04|06|08)-.*\.md$/;
const BURST_MS = 2 * 60 * 1000;

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let input = {};
  try {
    input = JSON.parse(raw || '{}');
  } catch {
    process.exit(0);
  }
  const ti = input.tool_input || {};
  const file = ti.file_path || '';
  const parts = file.split(/[\\/]/);
  const i = parts.lastIndexOf('.team');
  const name = parts[parts.length - 1];
  if (i === -1 || i !== parts.length - 2 || !VERSIONED.test(name)) process.exit(0);

  const teamDir = path.dirname(file);
  const doc = name.replace(/\.md$/, '');
  const histDir = path.join(teamDir, 'history', doc);
  const stateFile = path.join(histDir, '.state.json');
  const agent = input.agent_type || 'pm';
  const now = Date.now();
  const state = readJson(stateFile) || {};

  if (input.hook_event_name === 'PreToolUse') {
    const before = readText(file);
    if (before === null) {
      writeJson(stateFile, { ...state, pre: { version: null, hash: null } });
      process.exit(0);
    }
    const hash = sha(before);
    const version = parseVersion(before);
    const sameBurst = state.lastAgent === agent && now - (state.lastSnapshotAt || 0) < BURST_MS;
    if (hash !== state.lastHash && !sameBurst) {
      fs.mkdirSync(histDir, { recursive: true });
      const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
      fs.writeFileSync(path.join(histDir, `v${version || '0'}__${stamp}__${agent}.md`), before);
      state.lastSnapshotAt = now;
    }
    state.lastHash = hash;
    state.lastAgent = agent;
    state.pre = { version, hash };
    writeJson(stateFile, state);
    process.exit(0);
  }

  if (input.hook_event_name === 'PostToolUse') {
    const after = readText(file);
    if (after === null) process.exit(0);
    const hash = sha(after);
    const pre = state.pre || {};
    if (hash === pre.hash) process.exit(0); // nothing changed
    const version = parseVersion(after);
    state.lastHash = hash;
    writeJson(stateFile, state);

    const rec = { ts: new Date(now).toISOString(), type: 'doc', agent, file: name, from: pre.version, to: version };
    append(path.join(teamDir, 'history', 'index.jsonl'), JSON.stringify(rec));
    append(path.join(teamDir, 'activity.jsonl'), JSON.stringify({ ...rec, session: input.session_id || null }));
    append(path.join(teamDir, 'activity.log'), `${rec.ts} DOC   ${agent} updated ${name} ${pre.version || 'new'} → ${version || '?'}`);

    const notes = [];
    if (!version) notes.push('add the header line `> **Version:** x.y · **Updated:** <date> · **By:** <you>` under the title');
    else if (pre.version && !(compare(version, pre.version) > 0)) notes.push(`bump its Version (still ${version}; minor for an edit, major if scope/stack/contract/acceptance criteria changed) and update Updated/By`);
    const changelog = readText(path.join(teamDir, 'CHANGELOG.md')) || '';
    const prefix = name.slice(0, 2);
    const hasRow = version && changelog.split('\n').some((l) => l.includes(version) && (l.includes(doc) || l.includes(` ${prefix} `) || l.includes(`| ${prefix}`)));
    if (!hasRow) notes.push(`add a row at the top of .team/CHANGELOG.md (date | ${doc} | ${version || 'x.y'} | ${agent} | what changed and why | Task/Q/ADR ref)`);
    if (notes.length) {
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PostToolUse',
            additionalContext: `[Doc history] You changed .team/${name} (previous version saved in .team/history/${doc}/). Before finishing: ${notes.join('; ')}.`,
          },
        })
      );
    }
  }
  process.exit(0);
});

function parseVersion(text) {
  const m = text.match(/\*\*Version:\*\*\s*v?(\d+(?:\.\d+)*)/) || text.match(/^>?\s*Version:\s*v?(\d+(?:\.\d+)*)/m);
  return m ? m[1] : null;
}
function compare(a, b) {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let k = 0; k < Math.max(x.length, y.length); k++) {
    const d = (x[k] || 0) - (y[k] || 0);
    if (d) return d;
  }
  return 0;
}
function sha(s) {
  return crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
}
function readText(f) {
  try {
    return fs.readFileSync(f, 'utf8');
  } catch {
    return null;
  }
}
function readJson(f) {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
}
function writeJson(f, o) {
  try {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(o));
  } catch {}
}
function append(f, line) {
  try {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, line + '\n');
  } catch {}
}
