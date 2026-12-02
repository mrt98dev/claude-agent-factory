#!/usr/bin/env node
// PreToolUse hook (Edit|Write|NotebookEdit): enforce ownership of .team/ documents.
// Claude Code passes `agent_type` when the hook fires inside a subagent (or a session started
// with an agent). Unknown or missing agent types are allowed, so the hook never blocks the User
// or agents outside this team.
const path = require('path');

// file prefix → agents allowed to write it (pm may always write).
const OWNERS = {
  '00-': ['pm'],
  '01-': ['pm'],
  '02-': ['pm', 'ba-lead'],
  '03-': ['pm', 'design-lead'],
  '04-': ['pm', 'tech-lead', 'be-lead'],
  '06-': ['pm', 'tech-lead', 'be-lead', 'fe-lead'],
  '08-': ['pm', 'tech-lead', 'devops-lead'],
};
const TEAM_AGENTS = ['pm', 'ba-lead', 'design-lead', 'tech-lead', 'be-lead', 'fe-lead', 'qa-lead', 'code-reviewer', 'devops-lead', 'be-dev', 'fe-dev', 'qa-tester'];
const READ_ONLY = ['code-reviewer'];

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let input;
  try {
    input = JSON.parse(raw || '{}');
  } catch {
    process.exit(0);
  }
  const agent = input.agent_type;
  const ti = input.tool_input || {};
  const file = ti.file_path || ti.notebook_path || '';
  if (!agent || !TEAM_AGENTS.includes(agent) || !file) process.exit(0);

  const deny = (reason) => {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
      })
    );
    process.exit(0);
  };

  if (READ_ONLY.includes(agent)) deny(`${agent} is read-only: put findings in your report to the PM instead of editing files.`);

  const parts = file.split(/[\\/]/);
  const i = parts.lastIndexOf('.team');
  if (i !== -1 && parts[i + 1] === 'history') deny('.team/history/ is written only by the doc-history hook. Edit the current document instead; its previous version is saved automatically.');
  if (i === -1 || i !== parts.length - 2) process.exit(0); // not a top-level .team/ document
  const name = path.basename(file);
  const prefix = Object.keys(OWNERS).find((p) => name.startsWith(p));
  if (!prefix || OWNERS[prefix].includes(agent)) process.exit(0);

  deny(
    `.team/${name} is owned by ${OWNERS[prefix].join(', ')}. As ${agent}, put the proposed change in your report to your Lead/PM instead of editing it.`
  );
});
