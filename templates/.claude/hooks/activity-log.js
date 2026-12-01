#!/usr/bin/env node
// SubagentStart / SubagentStop hook: append one line per event to .team/activity.log so the User
// can follow what the team is doing (tail -f .team/activity.log). Never blocks anything.
const fs = require('fs');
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
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const teamDir = path.join(root, '.team');
  if (!fs.existsSync(teamDir)) process.exit(0);

  const event = input.hook_event_name || 'Subagent';
  const agent = input.agent_type || input.subagent_type || '?';
  const id = (input.agent_id || '').toString().slice(0, 8);
  const verb = /Start/.test(event) ? 'START' : /Stop/.test(event) ? 'STOP ' : event;
  let summary = '';
  const last = input.last_assistant_message;
  if (verb === 'STOP ' && typeof last === 'string') {
    summary = ' — ' + last.replace(/\s+/g, ' ').trim().slice(0, 160);
  }
  const line = `${new Date().toISOString()} ${verb} ${agent}${id ? ` (${id})` : ''}${summary}\n`;
  try {
    fs.appendFileSync(path.join(teamDir, 'activity.log'), line);
  } catch {}
  process.exit(0);
});
