'use strict';
// Chat with the PM from the dashboard by driving the User's own Claude Code CLI headlessly:
//   claude -p "<message>" --agent pm --output-format stream-json --verbose [--resume <session>]
//          --mcp-config <tmp> --permission-prompt-tool mcp__agent_factory_ui__approve
// One process per turn; the conversation continues through --resume. Permission prompts are sent to
// the dashboard by bin/permission-mcp.js. Uses whatever login/API key the User's `claude` uses.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const MCP_NAME = 'agent_factory_ui';

class PmChat {
  constructor({ dir, onEvent, uiUrl = null, uiToken = null, bin = process.env.AF_CLAUDE_BIN || 'claude' }) {
    this.dir = dir;
    this.onEvent = onEvent;
    this.bin = bin;
    this.uiUrl = uiUrl;
    this.uiToken = uiToken;
    this.sessionId = null;
    this.proc = null;
    this.available = spawnSync(process.platform === 'win32' ? 'where' : 'which', [bin]).status === 0 || fs.existsSync(bin);
  }

  connect(uiUrl, uiToken) {
    this.uiUrl = uiUrl;
    this.uiToken = uiToken;
  }

  status() {
    return { available: this.available, busy: !!this.proc, sessionId: this.sessionId };
  }

  mcpConfigFile() {
    const file = path.join(os.tmpdir(), `agent-factory-ui-mcp-${process.pid}.json`);
    const cfg = {
      mcpServers: {
        [MCP_NAME]: {
          command: process.execPath,
          args: [path.join(__dirname, 'permission-mcp.js')],
          env: { AF_UI_URL: this.uiUrl || '', AF_UI_TOKEN: this.uiToken || '' },
        },
      },
    };
    fs.writeFileSync(file, JSON.stringify(cfg), { mode: 0o600 });
    return file;
  }

  args(message) {
    const a = ['-p', message, '--agent', 'pm', '--output-format', 'stream-json', '--verbose', '--mcp-config', this.mcpConfigFile(), '--permission-prompt-tool', `mcp__${MCP_NAME}__approve`];
    if (this.sessionId) a.push('--resume', this.sessionId);
    return a;
  }

  send(message) {
    if (!this.available) throw new Error('Claude Code CLI ("claude") not found on PATH');
    if (this.proc) throw new Error('PM is still working on the previous message');
    if (!message.trim()) throw new Error('Empty message');
    this.onEvent({ kind: 'user', text: message });
    const proc = spawn(this.bin, this.args(message), { cwd: this.dir, env: { ...process.env, CLAUDE_PROJECT_DIR: this.dir }, stdio: ['ignore', 'pipe', 'pipe'] });
    this.proc = proc;
    this.onEvent({ kind: 'busy', busy: true });
    let buf = '';
    let stderr = '';
    proc.stdout.on('data', (c) => {
      buf += c;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        this.handleLine(line);
      }
    });
    proc.stderr.on('data', (c) => (stderr += c).length > 8000 && (stderr = stderr.slice(-8000)));
    proc.on('close', (code) => {
      if (buf.trim()) this.handleLine(buf);
      this.proc = null;
      if (code && stderr.trim()) this.onEvent({ kind: 'error', text: stderr.trim().split('\n').slice(-5).join('\n') });
      this.onEvent({ kind: 'busy', busy: false });
    });
    proc.on('error', (e) => {
      this.proc = null;
      this.onEvent({ kind: 'error', text: e.message });
      this.onEvent({ kind: 'busy', busy: false });
    });
  }

  handleLine(line) {
    let j;
    try {
      j = JSON.parse(line);
    } catch {
      return;
    }
    for (const e of parseStreamMessage(j)) {
      if (e.kind === 'session') this.sessionId = e.sessionId;
      this.onEvent(e);
    }
  }

  interrupt() {
    if (this.proc) this.proc.kill('SIGINT');
  }

  reset() {
    this.interrupt();
    this.sessionId = null;
    this.onEvent({ kind: 'session', sessionId: null });
  }

  close() {
    if (this.proc) this.proc.kill('SIGTERM');
    try {
      fs.unlinkSync(path.join(os.tmpdir(), `agent-factory-ui-mcp-${process.pid}.json`));
    } catch {}
  }
}

// Turn one stream-json message into UI chat events. Only the main thread (the PM) is shown in the
// chat; subagent traffic is shown in the timeline from .team/activity.jsonl.
function parseStreamMessage(j) {
  const out = [];
  if (!j || typeof j !== 'object') return out;
  if (j.type === 'system' && j.subtype === 'init' && j.session_id) out.push({ kind: 'session', sessionId: j.session_id, model: j.model || null });
  if (j.type === 'assistant' && !j.parent_tool_use_id && j.message && Array.isArray(j.message.content)) {
    for (const c of j.message.content) {
      if (c.type === 'text' && c.text.trim()) out.push({ kind: 'pm', text: c.text });
      if (c.type === 'tool_use') out.push({ kind: 'tool', name: c.name, summary: toolSummary(c.name, c.input || {}) });
    }
  }
  if (j.type === 'system' && /permission_denied/.test(j.subtype || '')) out.push({ kind: 'denied', text: JSON.stringify(j).slice(0, 300) });
  if (j.type === 'result') {
    const authError = typeof j.result === 'string' && /not logged in|please run \/login|invalid api key/i.test(j.result);
    if (authError) out.push({ kind: 'error', text: `${j.result} — log in by running "claude" in a terminal once, then retry.` });
    out.push({ kind: 'done', ok: !authError && !j.is_error && j.subtype === 'success', subtype: authError ? 'not logged in' : j.subtype, cost: j.total_cost_usd ?? null, usage: j.usage || null, turns: j.num_turns ?? null });
  }
  return out;
}

function toolSummary(name, input) {
  if (/^(Agent|Task)$/.test(name)) return `→ ${input.subagent_type || 'agent'}: ${input.description || ''}`;
  if (input.file_path) return input.file_path;
  if (input.command) return String(input.command).slice(0, 120);
  if (input.pattern) return input.pattern;
  return '';
}

module.exports = { PmChat, parseStreamMessage, MCP_NAME };
