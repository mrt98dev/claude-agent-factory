#!/usr/bin/env node
'use strict';
// Minimal MCP stdio server exposing one tool, `approve`, used with
// `claude -p --permission-prompt-tool mcp__agent_factory_ui__approve`.
// Each permission request is forwarded to the dashboard (AF_UI_URL + AF_UI_TOKEN); the User clicks
// Allow/Deny there and the decision is returned to Claude Code. No dashboard → deny.
// Test hooks: AF_APPROVE_AUTO=allow|deny skips the dashboard; AF_APPROVE_LOG=<file> appends requests.
const http = require('http');
const fs = require('fs');

const TIMEOUT_MS = 10 * 60 * 1000;

function reply(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
}
function replyError(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n');
}

function askDashboard(req) {
  const base = process.env.AF_UI_URL;
  if (!base) return Promise.resolve({ allow: false, message: 'No dashboard connected' });
  return new Promise((resolve) => {
    const body = JSON.stringify(req);
    const u = new URL('/api/permission/request', base);
    const r = http.request(
      { hostname: u.hostname, port: u.port, path: u.pathname, method: 'POST', timeout: TIMEOUT_MS, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), 'x-ui-token': process.env.AF_UI_TOKEN || '', Host: `localhost:${u.port}` } },
      (res) => {
        let b = '';
        res.on('data', (c) => (b += c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(b));
          } catch {
            resolve({ allow: false, message: 'Bad dashboard response' });
          }
        });
      }
    );
    r.on('timeout', () => {
      r.destroy();
      resolve({ allow: false, message: 'No answer from the User in time' });
    });
    r.on('error', () => resolve({ allow: false, message: 'Dashboard unreachable' }));
    r.end(body);
  });
}

async function decide(args) {
  if (process.env.AF_APPROVE_LOG) fs.appendFileSync(process.env.AF_APPROVE_LOG, JSON.stringify(args) + '\n');
  const auto = process.env.AF_APPROVE_AUTO;
  const d = auto ? { allow: auto === 'allow', message: 'auto' } : await askDashboard(args);
  return d.allow
    ? { behavior: 'allow', updatedInput: args.input || {} }
    : { behavior: 'deny', message: d.message || 'Denied by the User in the dashboard' };
}

let buf = '';
process.stdin.on('data', (c) => {
  buf += c;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (line) handle(line);
  }
});

async function handle(line) {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method, params = {} } = msg;
  if (id === undefined) return; // notification
  if (method === 'initialize') {
    return reply(id, { protocolVersion: params.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'agent-factory-ui', version: '1.0.0' } });
  }
  if (method === 'tools/list') {
    return reply(id, {
      tools: [
        {
          name: 'approve',
          description: 'Ask the User (in the Agent Factory dashboard) to allow or deny a tool call.',
          inputSchema: { type: 'object', properties: { tool_name: { type: 'string' }, input: { type: 'object' }, tool_use_id: { type: 'string' } }, required: ['tool_name', 'input'] },
        },
      ],
    });
  }
  if (method === 'tools/call') {
    const result = await decide(params.arguments || {});
    return reply(id, { content: [{ type: 'text', text: JSON.stringify(result) }] });
  }
  if (method === 'ping') return reply(id, {});
  replyError(id, -32601, `Method not found: ${method}`);
}
