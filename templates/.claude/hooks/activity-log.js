#!/usr/bin/env node
// Team activity recorder. Registered on several events; never blocks, never prints to the model.
//   UserPromptSubmit           → User → PM message
//   PreToolUse  (Agent|Task)   → delegation brief: caller → subagent
//   PostToolUse (Agent|Task)   → report: subagent → caller
//   SubagentStart / SubagentStop
//   Stop                       → PM reply to the User (when the event carries it)
// Writes .team/activity.jsonl (structured, read by the dashboard) and .team/activity.log (one
// human-readable line per event: `tail -f .team/activity.log`).
const fs = require('fs');
const path = require('path');

const MAX_TEXT = 20000; // keep the log bounded; the dashboard shows the full text up to this size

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

  const rec = toRecord(input);
  if (!rec) process.exit(0);
  rec.ts = new Date().toISOString();
  rec.session = input.session_id || null;
  try {
    fs.appendFileSync(path.join(teamDir, 'activity.jsonl'), JSON.stringify(rec) + '\n');
    fs.appendFileSync(path.join(teamDir, 'activity.log'), humanLine(rec) + '\n');
  } catch {}
  process.exit(0);
});

// The main thread runs as the "pm" agent; Claude Code reports agent_type for it when the session
// uses an agent, and for subagents always.
const caller = (i) => i.agent_type || 'pm';
const clip = (s) => (typeof s === 'string' && s.length > MAX_TEXT ? s.slice(0, MAX_TEXT) + '\n…[truncated]' : s);

function text(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map(text).filter(Boolean).join('\n');
  if (typeof v === 'object') {
    if (typeof v.text === 'string') return v.text;
    if (v.content !== undefined) return text(v.content);
    if (v.result !== undefined) return text(v.result);
    if (v.output !== undefined) return text(v.output);
  }
  return '';
}

function toRecord(i) {
  const ev = i.hook_event_name;
  const isAgentTool = /^(Agent|Task)$/.test(i.tool_name || '');
  if (ev === 'UserPromptSubmit') return { type: 'user', from: 'user', to: 'pm', text: clip(i.prompt || '') };
  if (ev === 'PreToolUse' && isAgentTool) {
    const t = i.tool_input || {};
    return { type: 'brief', from: caller(i), to: t.subagent_type || 'general-purpose', model: t.model || null, title: t.description || '', text: clip(t.prompt || ''), toolUseId: i.tool_use_id || null };
  }
  if (ev === 'PostToolUse' && isAgentTool) {
    const t = i.tool_input || {};
    return { type: 'report', from: t.subagent_type || 'general-purpose', to: caller(i), title: t.description || '', text: clip(text(i.tool_response)), toolUseId: i.tool_use_id || null };
  }
  if (ev === 'SubagentStart') return { type: 'start', agent: i.agent_type || '?', agentId: i.agent_id || null };
  if (ev === 'SubagentStop')
    return { type: 'stop', agent: i.agent_type || '?', agentId: i.agent_id || null, transcript: i.agent_transcript_path || null, text: clip(text(i.last_assistant_message)) };
  if (ev === 'Stop') {
    const msg = text(i.last_assistant_message);
    return msg ? { type: 'reply', from: 'pm', to: 'user', text: clip(msg), transcript: i.transcript_path || null } : { type: 'idle', agent: 'pm', transcript: i.transcript_path || null };
  }
  return null;
}

function humanLine(r) {
  const one = (s) => (s || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  switch (r.type) {
    case 'user': return `${r.ts} USER  → pm: ${one(r.text)}`;
    case 'brief': return `${r.ts} BRIEF ${r.from} → ${r.to}${r.model ? ` [${r.model}]` : ''}: ${one(r.title || r.text)}`;
    case 'report': return `${r.ts} REPORT ${r.from} → ${r.to}: ${one(r.text)}`;
    case 'start': return `${r.ts} START ${r.agent}`;
    case 'stop': return `${r.ts} STOP  ${r.agent}${r.text ? ' — ' + one(r.text) : ''}`;
    case 'reply': return `${r.ts} PM    → user: ${one(r.text)}`;
    default: return `${r.ts} ${r.type.toUpperCase()} ${r.agent || ''}`;
  }
}
