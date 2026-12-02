'use strict';
// Local team dashboard: org chart, live agent conversation, task board, token usage per agent,
// and (optionally) a chat box that talks to the PM through the Claude Code CLI.
// Zero dependencies. Binds to 127.0.0.1 only.
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { PmChat } = require('./pm-chat');


const PAGE = path.join(__dirname, '..', 'ui', 'index.html');

function startUi({ dir, port = 4317, open = true, chat = true, log = console.log, handleSignals = false }) {
  const teamDir = path.join(dir, '.team');
  const jsonl = path.join(teamDir, 'activity.jsonl');
  const token = crypto.randomBytes(16).toString('hex');
  const clients = new Set();
  const pm = chat ? new PmChat({ dir, onEvent: (e) => broadcast('chat', e) }) : null;
  // Permission requests from bin/permission-mcp.js wait here until the User clicks Allow/Deny.
  const pending = new Map(); // id → { req, res, timer }
  let permSeq = 0;
  function settlePermission(id, allow, message) {
    const p = pending.get(id);
    if (!p) return false;
    pending.delete(id);
    clearTimeout(p.timer);
    send(p.res, 200, JSON.stringify({ allow, message }), 'application/json');
    broadcast('permission-settled', { id, allow });
    return true;
  }

  // ---- live tail of activity.jsonl → SSE
  let offset = 0;
  let partial = '';
  function readNew() {
    let st;
    try {
      st = fs.statSync(jsonl);
    } catch {
      return [];
    }
    if (st.size < offset) offset = 0; // truncated / rotated
    if (st.size === offset) return [];
    const fd = fs.openSync(jsonl, 'r');
    const buf = Buffer.alloc(st.size - offset);
    fs.readSync(fd, buf, 0, buf.length, offset);
    fs.closeSync(fd);
    offset = st.size;
    const lines = (partial + buf.toString('utf8')).split('\n');
    partial = lines.pop();
    return lines.filter(Boolean).map(safeJson).filter(Boolean);
  }
  const history = readNew();
  let teamStamp = stamp();
  const timer = setInterval(() => {
    const fresh = readNew();
    for (const e of fresh) {
      history.push(e);
      broadcast('event', e);
    }
    const s = stamp();
    if (s !== teamStamp) {
      teamStamp = s;
      broadcast('team', teamState(dir));
    }
  }, 700);
  timer.unref();
  function stamp() {
    return ['05-TASK-BOARD.md', '00-PROJECT-CHARTER.md']
      .map((f) => {
        try {
          return fs.statSync(path.join(teamDir, f)).mtimeMs;
        } catch {
          return 0;
        }
      })
      .join(':');
  }

  function broadcast(kind, data) {
    const msg = `event: ${kind}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of clients) res.write(msg);
  }

  // ---- HTTP
  const server = http.createServer(async (req, res) => {
    // DNS-rebinding guard: only answer requests addressed to localhost.
    const host = (req.headers.host || '').split(':')[0];
    if (!['127.0.0.1', 'localhost'].includes(host)) return send(res, 403, 'forbidden');
    const url = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/') {
      const html = fs.readFileSync(PAGE, 'utf8').replace('__TOKEN__', token).replace('__CHAT__', pm ? (pm.available ? 'on' : 'missing') : 'off');
      return send(res, 200, html, 'text/html; charset=utf-8');
    }
    if (req.method === 'GET' && url.pathname === '/api/state') {
      return send(res, 200, JSON.stringify({ project: path.basename(dir), team: teamState(dir), events: history, usage: usageByAgent(history), chat: pm ? pm.status() : null, permissions: [...pending].map(([id, p]) => ({ id, tool: p.req.tool_name, input: p.req.input })) }), 'application/json');
    }
    if (req.method === 'GET' && url.pathname === '/api/usage') {
      return send(res, 200, JSON.stringify(usageByAgent(history)), 'application/json');
    }
    if (req.method === 'GET' && url.pathname === '/api/stream') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(': connected\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    // Mutating endpoints: per-run token (blocks CSRF from other websites).
    if (req.method === 'POST' && url.pathname === '/api/permission/request') {
      if (req.headers['x-ui-token'] !== token) return send(res, 403, 'bad token');
      const body = safeJson(await readBody(req)) || {};
      const id = `p${++permSeq}`;
      const timer = setTimeout(() => settlePermission(id, false, 'No answer from the User in time'), 9 * 60 * 1000);
      pending.set(id, { req: body, res, timer });
      broadcast('permission', { id, tool: body.tool_name || '?', input: body.input || {} });
      req.on('close', () => pending.has(id) && !res.writableEnded && (pending.delete(id), clearTimeout(timer)));
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/chat/permission') {
      if (req.headers['x-ui-token'] !== token) return send(res, 403, 'bad token');
      const body = safeJson(await readBody(req)) || {};
      const ok = settlePermission(String(body.id), body.allow === true, body.allow === true ? 'allowed' : 'Denied by the User in the dashboard');
      return ok ? send(res, 200, '{"ok":true}', 'application/json') : send(res, 409, JSON.stringify({ error: 'No such pending request' }), 'application/json');
    }
    if (req.method === 'POST' && url.pathname.startsWith('/api/chat')) {
      if (req.headers['x-ui-token'] !== token) return send(res, 403, 'bad token');
      if (!pm) return send(res, 400, 'chat disabled');
      const body = safeJson(await readBody(req)) || {};
      try {
        if (url.pathname === '/api/chat') pm.send(String(body.message || '').slice(0, 20000));
        else if (url.pathname === '/api/chat/stop') pm.interrupt();
        else if (url.pathname === '/api/chat/new') pm.reset();
        else return send(res, 404, 'not found');
        return send(res, 200, '{"ok":true}', 'application/json');
      } catch (e) {
        return send(res, 409, JSON.stringify({ error: e.message }), 'application/json');
      }
    }
    send(res, 404, 'not found');
  });

  server.listen(port, '127.0.0.1', () => {
    const url = `http://localhost:${server.address().port}`;
    if (pm) pm.connect(url, token);
    log(`🖥  Agent Factory dashboard: ${url}   (Ctrl+C để dừng)`);
    if (pm && !pm.available) log('   ⚠ Không tìm thấy lệnh "claude" — ô chat bị tắt, dashboard vẫn xem được.');
    if (open) openBrowser(url);
  });
  server.on('error', (e) => {
    log(`✖ Không mở được cổng ${port}: ${e.message}. Thử --port <số khác>.`);
    process.exitCode = 1;
  });
  const stop = () => {
    clearInterval(timer);
    for (const id of [...pending.keys()]) settlePermission(id, false, 'Dashboard closed');
    if (pm) pm.close();
    server.close();
  };
  if (handleSignals) {
    process.on('SIGINT', () => {
      stop();
      process.exit(0);
    });
  }
  return { server, stop, token };
}

// ---- data helpers
function safeJson(s) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

function readBody(req) {
  return new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => {
      b += c;
      if (b.length > 1e6) req.destroy();
    });
    req.on('end', () => resolve(b));
  });
}

function send(res, code, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}

function frontmatter(md) {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const out = {};
  if (!m) return out;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (kv) out[kv[1]] = kv[2].replace(/^'(.*)'$/, '$1');
  }
  return out;
}

function mdTable(md) {
  const lines = md.split('\n').filter((l) => l.trim().startsWith('|'));
  if (lines.length < 2) return [];
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const header = cells(lines[0]);
  return lines
    .slice(1)
    .filter((l) => !/^\|\s*:?-/.test(l.trim()))
    .map((l) => Object.fromEntries(cells(l).map((c, i) => [header[i], c])));
}

function teamState(dir) {
  const agentsDir = path.join(dir, '.claude', 'agents');
  let agents = [];
  try {
    agents = fs
      .readdirSync(agentsDir)
      .filter((f) => f.endsWith('.md'))
      .map((f) => {
        const fm = frontmatter(fs.readFileSync(path.join(agentsDir, f), 'utf8'));
        return { name: fm.name || f.replace(/\.md$/, ''), model: fm.model || 'inherit', color: fm.color || null, description: fm.description || '' };
      });
  } catch {}
  const read = (f) => {
    try {
      return fs.readFileSync(path.join(dir, '.team', f), 'utf8');
    } catch {
      return '';
    }
  };
  const charter = read('00-PROJECT-CHARTER.md');
  const field = (re) => ((charter.match(re) || [])[1] || '').trim();
  const tasks = mdTable(read('05-TASK-BOARD.md')).filter((r) => {
    const id = r['Task ID'];
    return id && id !== '-';
  });
  return { agents, tasks, status: field(/\*\*(?:Status|Trạng thái):\*\*\s*(.+)/), name: field(/\*\*Project name:\*\*\s*(.+)/), language: field(/\*\*Working language:\*\*\s*(.+)/) };
}

// Token usage per agent, read from Claude Code transcripts referenced by the activity log.
// Transcript lines with message.usage are summed once per message id.
const usageCache = new Map(); // file → { mtime, usage }
function transcriptUsage(file) {
  let st;
  try {
    st = fs.statSync(file);
  } catch {
    return null;
  }
  const hit = usageCache.get(file);
  if (hit && hit.mtime === st.mtimeMs) return hit.usage;
  const seen = new Set();
  const u = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const j = safeJson(line);
    const m = j && j.message;
    if (!m || !m.usage || j.isSidechain === true) continue;
    const id = m.id || j.uuid;
    if (id && seen.has(id)) continue;
    if (id) seen.add(id);
    u.input += m.usage.input_tokens || 0;
    u.output += m.usage.output_tokens || 0;
    u.cacheRead += m.usage.cache_read_input_tokens || 0;
    u.cacheWrite += m.usage.cache_creation_input_tokens || 0;
  }
  usageCache.set(file, { mtime: st.mtimeMs, usage: u });
  return u;
}

function usageByAgent(events) {
  const files = new Map(); // transcript → agent
  for (const e of events) {
    if (e.type === 'stop' && e.transcript) files.set(e.transcript, e.agent);
    if ((e.type === 'reply' || e.type === 'idle') && e.transcript) files.set(e.transcript, 'pm');
  }
  const out = {};
  for (const [file, agent] of files) {
    const u = transcriptUsage(file);
    if (!u) continue;
    const t = (out[agent] = out[agent] || { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, runs: 0 });
    for (const k of ['input', 'output', 'cacheRead', 'cacheWrite']) t[k] += u[k];
    t.runs++;
  }
  return out;
}

function openBrowser(url) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  execFile(cmd, args, () => {});
}

module.exports = { startUi, teamState, usageByAgent, transcriptUsage };
