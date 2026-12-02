#!/usr/bin/env node
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const PKG = require('../package.json');
const TEMPLATE_DIR = path.join(__dirname, '..', 'templates');
const REGISTRY_FILE = process.env.AGENT_FACTORY_REGISTRY || path.join(TEMPLATE_DIR, '.claude', 'skills', 'skill-bootstrapper', 'registry.json');
const MANIFEST = path.join('.claude', '.agent-factory.json');
const PARTS = ['agents', 'skills', 'hooks', 'settings', 'team', 'claude-md'];
const WORKERS = ['be-dev', 'fe-dev', 'qa-tester'];
const SCRIPT_EXT = /\.(py|sh|bash|zsh|js|mjs|cjs|ts|rb|pl|ps1|bat|cmd|exe)$/i;

// Model theo vai trò cho từng profile. Alias hợp lệ trong Claude Code: fable | opus | sonnet | haiku | inherit | full model ID.
// Chính sách chọn model theo độ khó: cấp trên chọn model cho TỪNG lần giao việc trong khoảng [floor, ceiling]
// (skill model-routing). Model trong file agent chỉ là mặc định khi không truyền model.
const ROUTING = {
  balanced: { floor: 'haiku', ceiling: 'opus' },
  quality: { floor: 'sonnet', ceiling: 'opus' },
  budget: { floor: 'haiku', ceiling: 'sonnet' },
};
const PROFILES = {
  balanced: { pm: 'opus', 'tech-lead': 'opus', 'be-lead': 'opus', 'fe-lead': 'opus', 'ba-lead': 'sonnet', 'design-lead': 'sonnet', 'qa-lead': 'sonnet', 'be-dev': 'sonnet', 'fe-dev': 'sonnet', 'qa-tester': 'sonnet', 'code-reviewer': 'opus', 'devops-lead': 'sonnet' },
  quality: { pm: 'opus', 'tech-lead': 'opus', 'be-lead': 'opus', 'fe-lead': 'opus', 'ba-lead': 'opus', 'design-lead': 'opus', 'qa-lead': 'opus', 'be-dev': 'opus', 'fe-dev': 'opus', 'qa-tester': 'sonnet', 'code-reviewer': 'opus', 'devops-lead': 'opus' },
  budget: { pm: 'sonnet', 'tech-lead': 'sonnet', 'be-lead': 'sonnet', 'fe-lead': 'sonnet', 'ba-lead': 'sonnet', 'design-lead': 'haiku', 'qa-lead': 'sonnet', 'be-dev': 'haiku', 'fe-dev': 'haiku', 'qa-tester': 'haiku', 'code-reviewer': 'sonnet', 'devops-lead': 'sonnet' },
};
// Lệnh hiển thị trong gợi ý: tên bin đang chạy nếu cài toàn cục, ngược lại là dạng npx.
const CMD = /^(init-agents|claude-agent-factory)$/.test(path.basename(process.argv[1] || '')) && !/[\\/]_npx[\\/]/.test(process.argv[1] || '')
  ? path.basename(process.argv[1])
  : `npx ${PKG.name}@latest`;
const ADVISOR_MODELS = ['fable', 'opus', 'sonnet', 'haiku'];
// Tuỳ chọn được ghi vào manifest để "update" dùng lại.
const REMEMBERED = ['profile', 'stack', 'worktree', 'advisor', 'devops', 'notify', 'gitnexus', 'officialSkills'];
// GitNexus code graph (optional). Pinned; license is PolyForm Noncommercial.
const GITNEXUS_VERSION = '1.6.12';
const GITNEXUS_AGENTS = ['tech-lead', 'code-reviewer', 'be-lead', 'fe-lead'];
const GITNEXUS_TOOLS = ['list_repos', 'query', 'context', 'impact', 'trace', 'detect_changes'].map((t) => `mcp__gitnexus__${t}`);
const DEFAULTS = { profile: 'balanced', stack: null, worktree: false, advisor: null, devops: false, notify: false, gitnexus: true, officialSkills: true };

const HELP = `
${PKG.name} v${PKG.version}
Khởi tạo nhà máy Agent phân cấp (PM → Lead → Worker) cho Claude Code.

Cách dùng:
  npx @mrt98dev/claude-agent-factory@latest [lệnh] [thư-mục] [tuỳ chọn]
  init-agents [lệnh] [thư-mục] [tuỳ chọn]        (khi đã cài: npm i -g @mrt98dev/claude-agent-factory)

Lệnh:
  init                 (mặc định) Cài template vào dự án. Bỏ qua file đã tồn tại.
  update               Cập nhật template: ghi đè file bạn CHƯA sửa, file đã sửa ghi thành
                       <file>.new. Dùng lại profile/stack/worktree/advisor/devops/notify đã chọn.
                       Bật thêm thành phần sau này: update --with-devops
                       Không bao giờ đụng tới .team/.
  doctor               Kiểm tra cấu hình đã cài (frontmatter, settings, hooks, git).
  list                 Liệt kê agents, skills, stack và profile có sẵn.
  skills               Liệt kê các gói skill (cài khi cần, sau khi chốt stack).
  skills add <gói...>  Cài gói skill: gói của team (kèm kit) hoặc gói chính thống (GitHub,
                       ghim commit). --detect: cài các gói khớp code hiện có.
  skills add <owner/repo@skill>
                       Cài skill tìm được trên skills.sh (ghim commit lúc cài). Tự cài khi có
                       ≥ 1.000 lượt cài và không chứa file thực thi — skill có file thực thi chỉ
                       tự cài nếu từ nguồn uy tín (anthropics, vercel-labs, microsoft, …).
                       --min-installs <n> để đổi ngưỡng.
  skills add-any <owner/repo@skill>
                       Bỏ qua kiểm tra trên (dùng khi người dùng đã duyệt).
  ui                   Mở dashboard: sơ đồ team, hội thoại giữa các agent, task, token,
                       và ô chat với PM (dùng lệnh "claude" trên máy bạn).
                       --port <n> (mặc định 4317) · --no-open · --no-chat

Tuỳ chọn:
  --dir <path>        Thư mục dự án (mặc định: thư mục hiện tại).
  --stack <a,b>       Đã biết stack từ trước: cài luôn skill cho stack đó (vd: nextjs,prisma).
                      Mặc định không cài skill stack nào cho tới khi team chốt stack.
  --no-official-skills Không tải skill từ GitHub lúc cài (mặc định có tải find-skills để
                      tìm skill trên skills.sh).
  --only <a,b>        Chỉ cài một số phần: ${PARTS.join(', ')}
  --profile <p>       Chính sách model: ${Object.keys(PROFILES).join(' | ')} (mặc định: balanced).
                      Cấp trên chọn model theo độ khó từng việc, trong khoảng floor–ceiling:
                      balanced haiku–opus · quality sonnet–opus · budget haiku–sonnet
  --worktree          be-dev, fe-dev chạy trong git worktree riêng + worktree.baseRef = "head".
  --advisor <model>   Bật Advisor (advisorModel): ${ADVISOR_MODELS.join(' | ')}.
  --with-devops       Thêm devops-lead (CI/CD, môi trường, release; không tự deploy).
  --no-gitnexus       Không cài code graph GitNexus (mặc định CÓ cài: MCP cho tech-lead,
                      code-reviewer, be/fe-lead; agent tự dùng khi review diff lớn, đổi code
                      dùng chung, khảo sát repo lớn). Giấy phép GitNexus: PolyForm Noncommercial
                      — dùng thương mại cần license riêng.
  --notify            Thông báo desktop khi Claude chờ bạn (Notification hook).
  --no-statusline     Không cài status line của team trong Claude CLI.
  --force             Ghi đè file template / skill đã tồn tại (trừ .team/; CLAUDE.md chỉ thay khối marker).
  --dry-run           Chỉ in kế hoạch, không ghi file, không tải gì.
  -h, --help | -v, --version
`;

// ---------------------------------------------------------------- args
function parseArgs(argv) {
  const o = { cmd: 'init', dir: process.cwd(), only: null, force: false, dryRun: false, packs: [], set: {}, port: 4317, open: true, chat: true, statusline: true };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => {
      const v = a.includes('=') ? a.split('=').slice(1).join('=') : argv[++i];
      if (v === undefined || v.startsWith('--')) fail(`Thiếu giá trị cho ${a}`);
      return v;
    };
    const list = () => val().split(',').map((s) => s.trim()).filter(Boolean);
    switch (a.split('=')[0]) {
      case '-h': case '--help': o.cmd = 'help'; break;
      case '-v': case '--version': o.cmd = 'version'; break;
      case '--force': o.force = true; break;
      case '--dry-run': o.dryRun = true; break;
      case '--official-skills': o.set.officialSkills = true; break;
      case '--no-official-skills': o.set.officialSkills = false; break;
      case '--detect': o.detect = true; break;
      case '--min-installs': o.minInstalls = parseInt(val(), 10) || 1000; break;
      case '--worktree': o.set.worktree = true; break;
      case '--with-devops': o.set.devops = true; break;
      case '--with-gitnexus': o.set.gitnexus = true; break;
      case '--no-gitnexus': o.set.gitnexus = false; break;
      case '--port': o.port = parseInt(val(), 10) || 4317; break;
      case '--no-open': o.open = false; break;
      case '--no-chat': o.chat = false; break;
      case '--no-statusline': o.statusline = false; break;
      case '--notify': o.set.notify = true; break;
      case '--dir': o.dir = path.resolve(val()); break;
      case '--profile': o.set.profile = val(); break;
      case '--advisor': o.set.advisor = val(); break;
      case '--only': o.only = list(); break;
      case '--stack': o.set.stack = list().map((s) => s.toLowerCase()); break;
      default:
        if (a.startsWith('-')) fail(`Tuỳ chọn không hợp lệ: ${a}`);
        rest.push(a);
    }
  }
  if (o.cmd === 'init' && ['init', 'update', 'doctor', 'list', 'skills', 'ui'].includes(rest[0])) o.cmd = rest.shift();
  if (o.cmd === 'skills') {
    const sub = ['add', 'add-any', 'list'].includes(rest[0]) ? rest.shift() : 'list';
    if (sub === 'add' || sub === 'add-any') {
      o.cmd = 'skills-add';
      o.untrusted = sub === 'add-any';
      o.packs = rest.splice(0);
      if (!o.packs.length && !o.detect) fail(`Thiếu tên gói. Vd: ${CMD} skills add nextjs`);
    }
  }
  if (rest[0]) o.dir = path.resolve(rest[0]);
  const { profile, advisor } = o.set;
  if (profile && !PROFILES[profile]) fail(`Profile không hợp lệ: ${profile}`);
  if (advisor && !ADVISOR_MODELS.includes(advisor) && !/^claude-/.test(advisor)) fail(`Advisor model không hợp lệ: ${advisor}`);
  if (o.only) for (const p of o.only) if (!PARTS.includes(p)) fail(`Phần không hợp lệ trong --only: ${p}`);
  return o;
}

// Gộp tuỳ chọn: cờ dòng lệnh > (khi update) tuỳ chọn đã lưu trong manifest > mặc định.
function resolveOptions(o, manifest) {
  const saved = o.cmd === 'update' ? manifest.options || {} : {};
  for (const k of REMEMBERED) o[k] = k in o.set ? o.set[k] : k in saved ? saved[k] : DEFAULTS[k];
  return o;
}

function fail(msg) {
  console.error(`✖ ${msg}\n  Chạy "${CMD} --help" để xem hướng dẫn.`);
  process.exit(1);
}

// ---------------------------------------------------------------- helpers
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
const toPosix = (p) => p.split(path.sep).join('/');

function walk(dir, base = dir) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) out.push(...walk(full, base));
    else out.push(toPosix(path.relative(base, full)));
  }
  return out.sort();
}


function partOf(file) {
  if (file === 'CLAUDE.md') return 'claude-md';
  if (file === '.claude/settings.json') return 'settings';
  if (file.startsWith('.team/')) return 'team';
  if (file.startsWith('.claude/agents/')) return 'agents';
  if (file.startsWith('.claude/skills/')) return 'skills';
  if (file.startsWith('.claude/hooks/')) return 'hooks';
  return 'other';
}


function selected(file, o) {
  const part = partOf(file);
  if (o.only && part !== 'other' && !o.only.includes(part)) return false;
  if (file === '.claude/agents/devops-lead.md') return !!o.devops;
  if (file.startsWith('.claude/skills/code-graph/')) return !!o.gitnexus;
  if (file.startsWith('stack-skills/')) return false; // bundled source for `skills add`, not copied at init
  return true;
}

function setFrontmatter(md, key, value) {
  const m = md.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return md;
  let fm = m[1];
  const re = new RegExp(`^${key}:.*$`, 'm');
  fm = re.test(fm) ? fm.replace(re, `${key}: ${value}`) : `${fm}\n${key}: ${value}`;
  return md.replace(m[0], `---\n${fm}\n---`);
}

// Biến đổi nội dung template theo tuỳ chọn trước khi ghi.
function render(file, buf, o) {
  if (file.endsWith('.md')) {
    let md = applyConditionals(buf.toString('utf8'), o).split('{{GITNEXUS_VERSION}}').join(GITNEXUS_VERSION).split('{{MODEL_FLOOR}}').join(ROUTING[o.profile].floor).split('{{MODEL_CEILING}}').join(ROUTING[o.profile].ceiling);
    const agent = file.match(/^\.claude\/agents\/(.+)\.md$/);
    if (agent) {
      const model = PROFILES[o.profile][agent[1]];
      if (model) md = setFrontmatter(md, 'model', model);
      if (o.worktree && ['be-dev', 'fe-dev'].includes(agent[1])) md = setFrontmatter(md, 'isolation', 'worktree');
      if (o.gitnexus && GITNEXUS_AGENTS.includes(agent[1])) {
        const tools = (md.match(/^tools:\s*(.*)$/m) || [])[1];
        if (tools) md = setFrontmatter(md, 'tools', `${tools}, ${GITNEXUS_TOOLS.join(', ')}`);
      }
    }
    return Buffer.from(md);
  }
  if (file === '.claude/settings.json') return Buffer.from(JSON.stringify(renderSettings(JSON.parse(buf), o), null, 2) + '\n');
  return buf;
}

// Khối điều kiện theo dòng: {{#devops}}…{{/devops}} giữ khi bật, {{^devops}}…{{/devops}} giữ khi tắt.
function applyConditionals(md, o) {
  if (!o.devops) md = md.replace(/, devops-lead\)/g, ')');
  // Inline form on one line: text{{#devops}}, extra{{/devops}} more text.
  md = md.replace(/\{\{([#^])(\w+)\}\}(.*?)\{\{\/\2\}\}/g, (m, t, k, body) => ((t === '#' ? !!o[k] : !o[k]) ? body : ''));
  const out = [];
  const stack = [];
  for (const line of md.split('\n')) {
    const open = line.trim().match(/^\{\{([#^])(\w+)\}\}$/);
    const close = line.trim().match(/^\{\{\/(\w+)\}\}$/);
    if (open) {
      stack.push(open[1] === '#' ? !!o[open[2]] : !o[open[2]]);
      continue;
    }
    if (close) {
      stack.pop();
      continue;
    }
    if (stack.every(Boolean)) out.push(line);
  }
  return out.join('\n');
}

function renderSettings(s, o) {
  if (o.gitnexus) {
    s.permissions = s.permissions || {};
    s.permissions.allow = [...(s.permissions.allow || []), ...GITNEXUS_TOOLS, `Bash(npx -y gitnexus@${GITNEXUS_VERSION} analyze *)`];
    s.permissions.deny = [...(s.permissions.deny || []), 'mcp__gitnexus__rename'];
    s.env = { ...(s.env || {}), MCP_TIMEOUT: '90000' }; // first npx start of the MCP server can be slow
  }
  // Enforce the profile's model range: Claude Code denies Agent calls that request a model outside it.
  const tiers = ['haiku', 'sonnet', 'opus', 'fable'];
  const r = ROUTING[o.profile];
  const outside = tiers.filter((t, i) => i < tiers.indexOf(r.floor) || i > tiers.indexOf(r.ceiling));
  s.permissions = s.permissions || {};
  s.permissions.deny = [...(s.permissions.deny || []), ...outside.map((t) => `Agent(model:${t})`)];
  if (o.statusline === false) delete s.statusLine;
  if (o.notify) {
    s.hooks = s.hooks || {};
    s.hooks.Notification = [{ hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/notify.js"' }] }];
  }
  if (o.worktree) s.worktree = Object.assign({}, s.worktree, { baseRef: 'head' });
  if (o.advisor) s.advisorModel = o.advisor;
  return s;
}

// Gộp settings: object gộp đệ quy, mảng hợp nhất (không trùng), giá trị vô hướng của người dùng được giữ.
function mergeSettings(user, tpl) {
  if (Array.isArray(user) && Array.isArray(tpl)) {
    const out = [...user];
    for (const item of tpl) if (!out.some((x) => JSON.stringify(x) === JSON.stringify(item))) out.push(item);
    return out;
  }
  if (user && tpl && typeof user === 'object' && typeof tpl === 'object') {
    const out = { ...user };
    for (const k of Object.keys(tpl)) out[k] = k in user ? mergeSettings(user[k], tpl[k]) : tpl[k];
    return out;
  }
  return user === undefined ? tpl : user;
}

function mergeClaudeMd(existing, tpl) {
  const start = '<!-- agent-factory:start -->';
  const end = '<!-- agent-factory:end -->';
  const block = tpl.slice(tpl.indexOf(start), tpl.indexOf(end) + end.length);
  if (existing.includes(start) && existing.includes(end)) {
    return existing.slice(0, existing.indexOf(start)) + block + existing.slice(existing.indexOf(end) + end.length);
  }
  return existing.replace(/\s*$/, '\n\n') + block + '\n';
}

function readManifest(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, MANIFEST), 'utf8'));
  } catch {
    return { files: {}, skills: {} };
  }
}

function writeManifest(dir, m) {
  fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(dir, MANIFEST), JSON.stringify(m, null, 2) + '\n');
}

// ---------------------------------------------------------------- init / update
function install(o) {
  if (!fs.existsSync(o.dir)) fail(`Thư mục không tồn tại: ${o.dir}`);
  const manifest = readManifest(o.dir);
  resolveOptions(o, manifest);
  const isUpdate = o.cmd === 'update';
  // Không ghi đè status line riêng của người dùng (user settings thấp hơn project settings).
  if (o.statusline !== false && userStatusLine()) {
    o.statusline = false;
    o.notes = (o.notes || []).concat('Bạn đã có statusLine riêng trong ~/.claude/settings.json nên status line của team không được bật. Xem lệnh trong README nếu muốn dùng.');
  }
  const next = {
    version: PKG.version,
    options: Object.fromEntries(REMEMBERED.map((k) => [k, o[k]])),
    files: { ...manifest.files },
    skills: { ...(manifest.skills || {}) },
  };
  const plan = [];

  for (const file of walk(TEMPLATE_DIR)) {
    if (!selected(file, o)) continue;
    const dest = path.join(o.dir, file);
    const content = render(file, fs.readFileSync(path.join(TEMPLATE_DIR, file)), o);
    const exists = fs.existsSync(dest);
    const part = partOf(file);
    let action;
    let out = content;
    let target = dest;

    if (!exists) action = 'create';
    else if (part === 'team') action = 'skip'; // dữ liệu dự án — không bao giờ ghi đè
    else if (part === 'settings') {
      const current = fs.readFileSync(dest, 'utf8');
      let user;
      try {
        user = JSON.parse(current);
      } catch {
        fail(`${file} không phải JSON hợp lệ — hãy sửa trước khi chạy lại.`);
      }
      // The model-range rules belong to the kit: replace them so switching --profile doesn't accumulate.
      if (user.permissions && Array.isArray(user.permissions.deny)) user.permissions.deny = user.permissions.deny.filter((d) => !/^Agent\(model:/.test(d));
      const merged = JSON.stringify(mergeSettings(user, JSON.parse(content)), null, 2) + '\n';
      out = Buffer.from(merged);
      action = merged === current ? 'skip' : 'merge';
    } else if (part === 'claude-md') {
      const current = fs.readFileSync(dest, 'utf8');
      const merged = mergeClaudeMd(current, content.toString('utf8'));
      out = Buffer.from(merged);
      action = merged === current ? 'skip' : 'merge';
    } else {
      const current = fs.readFileSync(dest);
      if (current.equals(content)) action = 'skip';
      else if (o.force) action = 'overwrite';
      else if (isUpdate) {
        if (manifest.files[file] && manifest.files[file] === sha(current)) action = 'update';
        else {
          action = 'conflict';
          target = dest + '.new';
        }
      } else action = 'skip';
    }

    plan.push({ file, action });
    if (action === 'skip') {
      if (!next.files[file] && exists) next.files[file] = sha(fs.readFileSync(dest));
      continue;
    }
    if (!o.dryRun) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, out);
      if (file.startsWith('.claude/hooks/')) fs.chmodSync(target, 0o755);
    }
    if (action !== 'conflict') next.files[file] = sha(out);
  }

  const gi = ensureGitignore(o);
  if (gi) plan.push({ file: '.gitignore', action: gi });
  if (o.gitnexus) {
    const mcp = ensureMcpJson(o);
    if (mcp) plan.push({ file: '.mcp.json', action: mcp });
    o.notes = (o.notes || []).concat(
      `GitNexus ${GITNEXUS_VERSION} được cài mặc định. Giấy phép PolyForm Noncommercial — dùng cho mục đích thương mại cần mua license riêng từ tác giả, hoặc cài lại với --no-gitnexus.`,
      'Lần đầu mở claude, Claude Code sẽ hỏi bạn có tin server MCP "gitnexus" trong .mcp.json không — chọn đồng ý để agent dùng được code graph.',
      `Tạo index lần đầu (ở thư mục gốc dự án): npx -y gitnexus@${GITNEXUS_VERSION} analyze --skip-agents-md --skip-skills`
    );
    if (!nodeAtLeast('22.18.0')) o.notes.push(`GitNexus cần Node ^22.18 hoặc ≥24.11 — máy bạn đang dùng Node ${process.versions.node}, server MCP sẽ không khởi động được (agent tự quay về Grep). Nâng Node để dùng code graph.`);
  }
  if (!o.dryRun) writeManifest(o.dir, next);
  report(plan, o);

  // Official skills: always find-skills + packs for the detected (or --stack) tech stack.
  // AGENT_FACTORY_NO_FETCH=1 turns the automatic download off (tests, offline) unless asked explicitly.
  const autoFetch = o.officialSkills && (o.set.officialSkills === true || process.env.AGENT_FACTORY_NO_FETCH !== '1');
  if (!o.only || o.only.includes('skills')) {
    const reg = loadRegistry();
    const packs = initialPacks(o).filter((id) => autoFetch || isBundled(reg, id));
    if (packs.length) addSkills({ ...o, packs, auto: true });
  }
}

function userStatusLine() {
  const home = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  try {
    return !!JSON.parse(fs.readFileSync(path.join(home, 'settings.json'), 'utf8')).statusLine;
  } catch {
    return false;
  }
}

function ensureMcpJson(o) {
  const p = path.join(o.dir, '.mcp.json');
  let cfg = {};
  let existed = false;
  if (fs.existsSync(p)) {
    existed = true;
    try {
      cfg = JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch {
      o.notes = (o.notes || []).concat('.mcp.json không phải JSON hợp lệ — bỏ qua, hãy tự thêm server gitnexus.');
      return null;
    }
  }
  const want = { command: 'npx', args: ['-y', `gitnexus@${GITNEXUS_VERSION}`, 'mcp'] };
  cfg.mcpServers = cfg.mcpServers || {};
  if (JSON.stringify(cfg.mcpServers.gitnexus) === JSON.stringify(want)) return null;
  if (cfg.mcpServers.gitnexus && !o.force) {
    o.notes = (o.notes || []).concat('.mcp.json đã có server "gitnexus" khác cấu hình của kit — giữ nguyên (dùng --force để thay).');
    return null;
  }
  cfg.mcpServers.gitnexus = want;
  if (!o.dryRun) fs.writeFileSync(p, JSON.stringify(cfg, null, 2) + '\n');
  return existed ? 'merge' : 'create';
}

function nodeAtLeast(v) {
  const a = process.versions.node.split('.').map(Number);
  const b = v.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
}

function ensureGitignore(o) {
  const p = path.join(o.dir, '.gitignore');
  const want = ['.claude/worktrees/', '.claude/settings.local.json', '.team/activity.log', '.team/activity.jsonl', '.team/history/'].concat(o.gitnexus ? ['.gitnexus/'] : []);
  const current = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  const missing = want.filter((w) => !current.split(/\r?\n/).includes(w));
  if (!missing.length) return null;
  if (!o.dryRun) {
    const prefix = current && !current.endsWith('\n') ? '\n' : '';
    fs.writeFileSync(p, current + prefix + '\n# Claude Agent Factory\n' + missing.join('\n') + '\n');
  }
  return current ? 'merge' : 'create';
}

function report(plan, o) {
  const icon = { create: '+', overwrite: '!', update: '↑', merge: '~', conflict: '≠', skip: '-' };
  const label = { create: 'tạo mới', overwrite: 'ghi đè', update: 'cập nhật', merge: 'gộp', conflict: 'đã sửa → ghi .new', skip: 'bỏ qua' };
  console.log(`🚀 ${o.dryRun ? '[dry-run] ' : ''}${o.cmd === 'update' ? 'Cập nhật' : 'Khởi tạo'} Agent Factory v${PKG.version} → ${o.dir}`);
  console.log(`   profile=${o.profile}${o.stack ? ` stack=${o.stack.join(',')}` : ''}${o.worktree ? ' worktree=on' : ''}${o.devops ? ' devops=on' : ''}${o.notify ? ' notify=on' : ''}${o.gitnexus ? ' gitnexus=on' : ''}${o.advisor ? ` advisor=${o.advisor}` : ''}\n`);
  for (const { file, action } of plan) if (action !== 'skip') console.log(`  ${icon[action]} ${label[action].padEnd(18)} ${file}`);
  const counts = plan.reduce((m, p) => ((m[p.action] = (m[p.action] || 0) + 1), m), {});
  console.log('\n  ' + Object.entries(counts).map(([k, v]) => `${label[k]}: ${v}`).join(' · '));
  if (counts.conflict) console.log('  ⚠ Có file bạn đã chỉnh sửa — bản mới được ghi thành *.new, hãy so sánh và gộp thủ công.');
  for (const n of o.notes || []) console.log(`  ℹ ${n}`);
  if (o.dryRun) return console.log('\n  (dry-run: chưa ghi file nào)');
  console.log(`\n✅ Xong! Mở phiên làm việc với PM:\n   claude\n   Sau đó gõ /team-kickoff <ý tưởng> hoặc /team-status\n   Dashboard (xem các agent trao đổi + chat với PM): ${CMD} ui`);
}

// ---------------------------------------------------------------- official skills
function loadRegistry() {
  return JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8'));
}

// Packs installed by `init`: only find-skills (always), plus packs for a stack the User already named
// with --stack, plus `docker` when devops-lead is enabled (its preloaded skill). Everything else is
// installed after the stack is decided (skill-bootstrapper → `skills add`).
function initialPacks(o) {
  const reg = loadRegistry();
  const always = Object.keys(reg.packs).filter((id) => reg.packs[id].always);
  const fromStack = o.stack && !o.stack.includes('none') ? matchPacks(o.stack) : [];
  return [...new Set([...always, ...fromStack, ...(o.devops ? ['docker'] : [])])];
}

const isBundled = (reg, id) => reg.packs[id].skills.every((s) => reg.sources[s.source].ref === 'bundled');

// Packs whose `detect` hints match an existing codebase (package.json deps, marker files, text in files).
function detectPacks(dir) {
  const reg = loadRegistry();
  const read = (f) => {
    try {
      return fs.readFileSync(path.join(dir, f), 'utf8');
    } catch {
      return '';
    }
  };
  let deps = {};
  try {
    const pkg = JSON.parse(read('package.json'));
    deps = { ...pkg.dependencies, ...pkg.devDependencies };
  } catch {}
  return Object.entries(reg.packs)
    .filter(([, p]) => p.detect)
    .filter(([, p]) => {
      const d = p.detect;
      return (
        (d.deps || []).some((x) => x in deps) ||
        (d.files || []).some((f) => fs.existsSync(path.join(dir, f))) ||
        Object.entries(d.text || {}).some(([f, needle]) => read(f).toLowerCase().includes(needle))
      );
    })
    .map(([id]) => id);
}

// Packs matching stack keywords (official + team; community packs only when named exactly).
function matchPacks(stack) {
  const reg = loadRegistry();
  return Object.entries(reg.packs)
    .filter(([id, p]) => !p.always)
    .filter(([id, p]) => stack.includes(id) || (reg.sources[p.skills[0].source].tier !== 'community' && stack.some((s) => p.match.includes(s))))
    .map(([id]) => id);
}

function listPacks() {
  const reg = loadRegistry();
  console.log('Gói skill (cài khi cần, sau khi chốt stack):\n');
  for (const [id, p] of Object.entries(reg.packs)) {
    const srcs = [...new Set(p.skills.map((s) => s.source))].map((k) => reg.sources[k]);
    const tier = srcs.some((s) => s.tier === 'community') ? 'community' : srcs.every((s) => s.tier === 'team') ? 'team' : 'official';
    console.log(`  ${id.padEnd(14)} [${tier}] ${p.description}`);
    console.log(`  ${''.padEnd(14)} nguồn: ${srcs.map((s) => (s.ref === 'bundled' ? 'kèm theo kit' : `${s.repo}@${s.ref.slice(0, 7)} (${s.license})`)).join(', ')}`);
    console.log(`  ${''.padEnd(14)} skills: ${p.skills.map((s) => path.basename(s.path)).join(', ')}\n`);
  }
  console.log(`Cài gói:            ${CMD} skills add <gói...>          (vd: ${CMD} skills add nextjs e2e)`);
  console.log(`Theo code hiện có:  ${CMD} skills add --detect`);
  const min = (reg.autoInstall && reg.autoInstall.minInstalls) || 1000;
  console.log(`Skill trên skills.sh: ${CMD} skills add <owner/repo@skill>`);
  console.log(`  Tự cài nếu có ≥ ${min.toLocaleString('en-US')} lượt cài trên skills.sh và (không chứa file thực thi, hoặc thuộc nguồn uy tín).`);
  console.log(`  Nguồn uy tín: ${((reg.autoInstall && reg.autoInstall.trustedOwners) || []).join(', ')}`);
  console.log(`  Trường hợp khác (cần bạn duyệt): ${CMD} skills add-any <owner/repo@skill>`);
}

// Tải repo nguồn ở đúng commit (cache trong thư mục tạm). Nguồn "bundled" là skill đóng gói sẵn trong kit.
function fetchSource(src) {
  if (src.ref === 'bundled') return path.join(TEMPLATE_DIR, 'stack-skills');
  const base = process.env.AGENT_FACTORY_GIT_BASE || 'https://github.com/';
  const dir = path.join(os.tmpdir(), 'agent-factory-skills', `${src.repo.replace(/\//g, '_')}@${src.ref}`);
  if (fs.existsSync(path.join(dir, '.done'))) return dir;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    git('init', '-q');
    git('fetch', '-q', '--depth', '1', `${base}${src.repo}.git`, src.ref);
    git('-c', 'advice.detachedHead=false', 'checkout', '-q', 'FETCH_HEAD');
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw new Error(`không tải được ${src.repo}@${src.ref.slice(0, 7)}: ${(e.stderr || e.message).toString().trim()}`);
  }
  fs.writeFileSync(path.join(dir, '.done'), '');
  return dir;
}

// Commit hiện tại của nhánh mặc định — dùng để ghim skill tìm thấy trên skills.sh lúc cài.
function resolveHead(repo) {
  const base = process.env.AGENT_FACTORY_GIT_BASE || 'https://github.com/';
  try {
    const out = execFileSync('git', ['ls-remote', `${base}${repo}.git`, 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
    const sha = out.split(/\s/)[0];
    if (/^[0-9a-f]{40}$/.test(sha)) return sha;
  } catch {}
  throw new Error(`không đọc được commit của ${repo}`);
}

// Install count of a skill on skills.sh (public search API, same one `npx skills find` uses).
// Sync wrapper around fetch so the installer stays sequential. Returns null when not found/unreachable.
function lookupInstalls(ext) {
  const base = process.env.AGENT_FACTORY_SKILLS_API || 'https://skills.sh';
  let data;
  try {
    if (base.startsWith('file://')) data = JSON.parse(fs.readFileSync(new URL(base), 'utf8'));
    else {
      const url = `${base}/api/search?${new URLSearchParams({ q: ext.slug, owner: ext.owner.toLowerCase() })}`;
      const js = `fetch(${JSON.stringify(url)},{signal:AbortSignal.timeout(15000)}).then(r=>r.ok?r.text():Promise.reject(r.status)).then(t=>process.stdout.write(t)).catch(()=>process.exit(1))`;
      data = JSON.parse(execFileSync(process.execPath, ['-e', js], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'ignore'] }));
    }
  } catch {
    return null;
  }
  const want = `${ext.repo}/${ext.slug}`.toLowerCase();
  const hit = (data.skills || []).find(
    (s) => String(s.id).toLowerCase() === want || (String(s.source).toLowerCase() === ext.repo.toLowerCase() && [s.skillId, s.name].map((x) => String(x).toLowerCase()).includes(ext.slug.toLowerCase()))
  );
  return hit && typeof hit.installs === 'number' ? hit.installs : null;
}

// "owner/repo@skill" | "owner/repo/path/to/skill" | "https://github.com/owner/repo/tree/<ref>/path"
function parseExternalRef(ref) {
  const out = parseRef(ref);
  if (out) {
    out.raw = ref;
    out.slug = out.skill || (out.path ? path.posix.basename(out.path) : out.repo.split('/')[1]);
  }
  return out;
}
function parseRef(ref) {
  let m = ref.match(/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)(?:\/tree\/[^/]+\/(.+))?\/?$/);
  if (m) return { owner: m[1], repo: `${m[1]}/${m[2]}`, path: m[3] || null, skill: null };
  m = ref.match(/^([\w.-]+)\/([\w.-]+)@([\w.-]+)$/);
  if (m) return { owner: m[1], repo: `${m[1]}/${m[2]}`, path: null, skill: m[3] };
  m = ref.match(/^([\w.-]+)\/([\w.-]+)(?:\/(.+))?$/);
  if (m) return { owner: m[1], repo: `${m[1]}/${m[2]}`, path: m[3] || null, skill: null };
  return null;
}

// Find the skill folder inside a checked-out repo.
function locateSkill(root, ext) {
  if (ext.path) return fs.existsSync(path.join(root, ext.path, 'SKILL.md')) ? ext.path : null;
  const all = walk(root).filter((f) => f.endsWith('/SKILL.md') || f === 'SKILL.md').map((f) => path.posix.dirname(f));
  if (!ext.skill) return all.length === 1 ? all[0] : null;
  for (const c of [`skills/${ext.skill}`, ext.skill, `.claude/skills/${ext.skill}`]) if (all.includes(c)) return c;
  return (
    all.find((d) => path.posix.basename(d) === ext.skill) ||
    all.find((d) => (parseFrontmatter(fs.readFileSync(path.join(root, d, 'SKILL.md'), 'utf8')) || {}).name === ext.skill) ||
    null
  );
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    if (name === '.git') continue;
    const s = path.join(src, name);
    const d = path.join(dest, name);
    if (fs.lstatSync(s).isSymbolicLink()) continue; // không theo symlink từ nguồn bên ngoài
    if (fs.statSync(s).isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function addSkills(o) {
  if (!fs.existsSync(o.dir)) fail(`Thư mục không tồn tại: ${o.dir}`);
  const reg = loadRegistry();
  const packs = [...new Set([...o.packs, ...(o.detect ? detectPacks(o.dir) : [])])];
  if (o.detect && !packs.length) return console.log('Không phát hiện được stack nào khớp với registry trong dự án này.');
  // Build the list of skills to install: registry packs + external skills.sh refs.
  const items = [];
  for (const id of packs) {
    if (reg.packs[id]) {
      for (const sk of reg.packs[id].skills) items.push({ pack: id, src: reg.sources[sk.source], path: sk.path });
      continue;
    }
    const ext = parseExternalRef(id);
    if (!ext) fail(`Không có gói "${id}" và không phải dạng owner/repo@skill. Xem: ${CMD} skills`);
    // Auto-install rule: popular enough on skills.sh (installs ≥ minInstalls). add-any skips it (User-approved).
    let installs = null;
    if (!o.untrusted) {
      const min = o.minInstalls || (reg.autoInstall && reg.autoInstall.minInstalls) || 1000;
      installs = lookupInstalls(ext);
      const why =
        installs === null
          ? `không tìm thấy "${id}" trên skills.sh (hoặc không kết nối được)`
          : installs < min
            ? `chỉ có ${installs.toLocaleString('en-US')} lượt cài trên skills.sh (< ${min.toLocaleString('en-US')})`
            : null;
      if (why) {
        console.error(`✖ Không tự cài: ${why}.\n  Cần người dùng duyệt: ${CMD} skills add-any ${id}`);
        process.exitCode = 2;
        return;
      }
    }
    items.push({ pack: 'skills.sh', ext, installs, src: { repo: ext.repo, ref: null, license: '(see repo)', tier: 'skills.sh' }, path: ext.path });
  }

  const manifest = readManifest(o.dir);
  manifest.skills = manifest.skills || {};
  const skillsDir = path.join(o.dir, '.claude', 'skills');
  let installed = 0;
  let failed = 0;
  const installedNames = [];

  console.log(`\n📦 ${o.dryRun ? '[dry-run] ' : ''}Cài skill: ${packs.join(', ')}`);
  for (const it of items) {
    const label = it.src.ref === 'bundled' ? `kèm theo kit/${it.path}` : `${it.src.repo}/${it.path || (it.ext && it.ext.skill) || ''}`;
    if (o.dryRun) {
      console.log(`  + ${label}`);
      continue;
    }
    if (it.src.ref) {
      const known = Object.entries(manifest.skills).find(([n, m]) => m.repo === it.src.repo && m.path === it.path && m.ref === it.src.ref && fs.existsSync(path.join(skillsDir, n, 'SKILL.md')));
      if (known && !o.force) {
        if (!o.auto) console.log(`  - bỏ qua ${known[0]} (đã cài đúng phiên bản)`);
        continue;
      }
    }
    let root;
    let rel = it.path;
    try {
      if (!it.src.ref) it.src = { ...it.src, ref: resolveHead(it.src.repo) };
      root = fetchSource(it.src);
      if (it.ext) rel = locateSkill(root, it.ext);
      if (!rel) throw new Error('không tìm thấy thư mục skill (SKILL.md) trong repo');
    } catch (e) {
      console.log(`  ✖ ${label}: ${e.message}`);
      failed++;
      continue;
    }
    const from = path.join(root, rel);
    const skillMd = path.join(from, 'SKILL.md');
    if (!fs.existsSync(skillMd)) {
      console.log(`  ✖ ${label}: không có SKILL.md`);
      failed++;
      continue;
    }
    // Popular is not the same as safe: skills.sh skills that ship executable files install automatically
    // only from a reputable owner (autoInstall.trustedOwners); otherwise they need the User's OK.
    const srcScripts = walk(from).filter((f) => SCRIPT_EXT.test(f));
    const trustedOwners = ((reg.autoInstall && reg.autoInstall.trustedOwners) || []).map((x) => x.toLowerCase());
    if (it.ext && srcScripts.length && !o.untrusted && !trustedOwners.includes(it.ext.owner.toLowerCase())) {
      console.log(`  ✖ ${label}: có file thực thi (${srcScripts.slice(0, 4).join(', ')}${srcScripts.length > 4 ? ', …' : ''}) và "${it.ext.owner}" không thuộc nguồn uy tín — không tự cài.\n    Cần người dùng duyệt: ${CMD} skills add-any ${it.ext.raw}`);
      process.exitCode = 2;
      continue;
    }
    const fm = parseFrontmatter(fs.readFileSync(skillMd, 'utf8')) || {};
    const name = typeof fm.name === 'string' && /^[\w.-]+$/.test(fm.name) ? fm.name : path.basename(rel);
    const dest = path.join(skillsDir, name);
    if (fs.existsSync(dest) && !o.force && !manifest.skills[name]) {
      console.log(`  - bỏ qua ${name} (đã tồn tại, dùng --force để thay)`);
      continue;
    }
    fs.rmSync(dest, { recursive: true, force: true });
    copyDir(from, dest);
    // Giữ thông tin bản quyền: chép LICENSE của repo nếu skill không có sẵn.
    if (it.src.ref !== 'bundled' && !fs.readdirSync(dest).some((f) => /^licen[cs]e/i.test(f))) {
      const lic = fs.readdirSync(root).find((f) => /^licen[cs]e/i.test(f));
      if (lic) fs.copyFileSync(path.join(root, lic), path.join(dest, 'LICENSE'));
    }
    const scripts = walk(dest).filter((f) => SCRIPT_EXT.test(f));
    manifest.skills[name] = { pack: it.pack, repo: it.src.repo, ref: it.src.ref, path: rel, license: it.src.license, ...(it.installs != null ? { installs: it.installs } : {}) };
    installed++;
    installedNames.push(name);
    console.log(`  + ${name.padEnd(42)} ← ${label}${it.src.ref === 'bundled' ? '' : '@' + it.src.ref.slice(0, 7)}`);
    if (scripts.length) console.log(`    ⚠ có file thực thi, hãy đọc trước khi dùng: ${scripts.join(', ')}`);
  }
  if (!o.dryRun) writeManifest(o.dir, manifest);
  console.log(`\n  đã cài: ${installed}${failed ? ` · lỗi: ${failed}` : ''}${o.dryRun ? ' (dry-run: chưa tải gì)' : ''}`);
  if (installedNames.length) console.log(`  Skill mới: ${installedNames.join(', ')} — nhớ ghi vào mục "Skills in use" của .team/04-ARCHITECTURE.md.`);
  if (failed && o.auto) console.log(`  ⚠ Một số skill chưa tải được (mạng/GitHub). Thử lại sau: ${CMD} skills add ${packs.join(' ')}`);
  else if (failed) process.exitCode = 1;
}

// ---------------------------------------------------------------- doctor
function parseFrontmatter(md) {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const out = {};
  let lastKey = null;
  for (const line of m[1].split(/\r?\n/)) {
    if (/^\s+-\s+/.test(line) && lastKey) {
      out[lastKey] = [].concat(out[lastKey] || [], line.replace(/^\s+-\s+/, '').trim());
      continue;
    }
    if (/^\s/.test(line) || line.trim() === '' || line.trim().startsWith('#')) continue; // map lồng / dòng trống
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!kv) return { __error: `dòng không hợp lệ: "${line}"` };
    let v = kv[2];
    if (/^'.*'$/.test(v)) v = v.slice(1, -1);
    else if (/^".*"$/.test(v)) v = v.slice(1, -1);
    else if (/^[>|]/.test(v)) v = '(block)';
    else if (/:\s/.test(v)) return { __error: `giá trị của "${kv[1]}" chứa ": " mà không đặt trong nháy` };
    out[kv[1]] = v === '' ? [] : v;
    lastKey = kv[1];
  }
  return out;
}

function doctor(o) {
  const problems = [];
  const ok = [];
  const dir = o.dir;
  const exists = (p) => fs.existsSync(path.join(dir, p));
  const manifest = readManifest(dir);

  const agentsDir = path.join(dir, '.claude', 'agents');
  const agents = exists('.claude/agents') ? fs.readdirSync(agentsDir).filter((f) => f.endsWith('.md')) : [];
  if (!agents.length) problems.push(`Không tìm thấy .claude/agents/*.md — chạy ${CMD} trước.`);
  const names = new Set();
  for (const f of agents) {
    const md = fs.readFileSync(path.join(agentsDir, f), 'utf8');
    const fm = parseFrontmatter(md);
    if (!fm) problems.push(`agents/${f}: thiếu YAML frontmatter`);
    else if (fm.__error) problems.push(`agents/${f}: ${fm.__error}`);
    else {
      if (!fm.name || !fm.description) problems.push(`agents/${f}: thiếu name/description`);
      if (fm.name && fm.name + '.md' !== f) problems.push(`agents/${f}: name "${fm.name}" không khớp tên file`);
      if (fm.tools && !/\bSkill\b/.test(fm.tools)) problems.push(`agents/${f}: "tools" không có Skill — agent sẽ không dùng được .claude/skills/`);
      names.add(fm.name);
    }
  }
  if (agents.length) ok.push(`${agents.length} agent hợp lệ`);

  const skillsDir = path.join(dir, '.claude', 'skills');
  const skills = exists('.claude/skills') ? fs.readdirSync(skillsDir).filter((d) => fs.existsSync(path.join(skillsDir, d, 'SKILL.md'))) : [];
  for (const s of skills) {
    const fm = parseFrontmatter(fs.readFileSync(path.join(skillsDir, s, 'SKILL.md'), 'utf8'));
    if (!fm) problems.push(`skills/${s}: thiếu YAML frontmatter (dòng "---" phải là dòng đầu)`);
    else if (fm.__error && !(manifest.skills || {})[s]) problems.push(`skills/${s}: ${fm.__error}`);
    else if (!fm.__error && !fm.description) problems.push(`skills/${s}: thiếu description`);
  }
  for (const f of agents) {
    const fm = parseFrontmatter(fs.readFileSync(path.join(agentsDir, f), 'utf8')) || {};
    for (const s of [].concat(fm.skills || [])) if (!skills.includes(s)) problems.push(`agents/${f}: preload skill "${s}" không tồn tại`);
  }
  const external = Object.keys(manifest.skills || {}).filter((s) => skills.includes(s));
  if (skills.length) ok.push(`${skills.length} skill (${skills.filter((s) => s.startsWith('stack-')).length} stack, ${external.length} từ gói chính thống)`);

  let settings = null;
  if (exists('.claude/settings.json')) {
    try {
      settings = JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8'));
    } catch (e) {
      problems.push(`settings.json không hợp lệ: ${e.message}`);
    }
  } else problems.push('Thiếu .claude/settings.json');
  if (settings) {
    if (settings.agent && !names.has(settings.agent)) problems.push(`settings.agent = "${settings.agent}" nhưng không có agent tương ứng`);
    const deny = (settings.permissions && settings.permissions.deny) || [];
    for (const w of WORKERS) if (deny.some((d) => d.startsWith('Agent(') && d.includes(w))) problems.push(`permissions.deny chặn Agent(${w}) — quy tắc deny áp dụng toàn phiên nên Lead cũng không gọi được ${w}.`);
    const cmds = JSON.stringify(settings.hooks || {}).match(/\.claude\/hooks\/[\w.-]+/g) || [];
    for (const c of cmds) if (!exists(c)) problems.push(`Hook tham chiếu ${c} nhưng file không tồn tại`);
    if (settings.permissions && ['auto', 'bypassPermissions'].includes(settings.permissions.defaultMode)) problems.push('permissions.defaultMode auto/bypassPermissions không có hiệu lực ở project settings.');
    ok.push(`settings: agent=${settings.agent || '(không)'}${settings.advisorModel ? `, advisor=${settings.advisorModel}` : ''}${settings.worktree ? `, worktree.baseRef=${settings.worktree.baseRef}` : ''}`);
  }
  if (manifest.options) ok.push(`profile=${manifest.options.profile}`);

  if (manifest.options && manifest.options.gitnexus) {
    let mcp = null;
    try {
      mcp = JSON.parse(fs.readFileSync(path.join(dir, '.mcp.json'), 'utf8'));
    } catch {}
    if (!mcp || !mcp.mcpServers || !mcp.mcpServers.gitnexus) problems.push('Đã bật GitNexus nhưng .mcp.json không có server "gitnexus".');
    else ok.push(`gitnexus MCP: ${mcp.mcpServers.gitnexus.args.join(' ')}`);
    if (!exists('.gitnexus')) ok.push(`code graph chưa được index — chạy: npx -y gitnexus@${GITNEXUS_VERSION} analyze --skip-agents-md --skip-skills`);
  }
  for (const f of ['.claude/settings.json', '.claude/settings.local.json']) {
    let txt = '';
    try {
      txt = JSON.stringify(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).hooks || {});
    } catch {}
    if (/gitnexus/i.test(txt)) problems.push(`${f} có hook của GitNexus (tự chèn ngữ cảnh vào mọi grep/bash, tốn token cho cả Worker). Kit không cần các hook này — nên xoá.`);
  }
  if (exists('AGENTS.md') && /gitnexus/i.test(fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8'))) problems.push('AGENTS.md do GitNexus tạo — lần sau chạy analyze kèm --skip-agents-md --skip-skills.');
  for (const t of ['00-PROJECT-CHARTER.md', '01-CLARIFICATIONS.md', '04-ARCHITECTURE.md', '05-TASK-BOARD.md']) if (!exists(`.team/${t}`)) problems.push(`Thiếu .team/${t}`);
  if (!exists('.git')) problems.push('Không phải git repo — isolation: worktree và agent view (claude agents) sẽ không tách worktree được.');

  console.log(`🩺 Doctor — ${dir}\n`);
  for (const m of ok) console.log(`  ✔ ${m}`);
  for (const m of problems) console.log(`  ✖ ${m}`);
  console.log(problems.length ? `\n${problems.length} vấn đề cần xử lý.` : '\nMọi thứ ổn.');
  process.exitCode = problems.length ? 1 : 0;
}

function list() {
  const ag = fs.readdirSync(path.join(TEMPLATE_DIR, '.claude', 'agents')).map((f) => f.replace('.md', ''));
  const sk = fs.readdirSync(path.join(TEMPLATE_DIR, '.claude', 'skills'));
  console.log(`Agents (${ag.length}): ${ag.join(', ')}`);
  console.log(`Skills (${sk.length}): ${sk.join(', ')}`);
  console.log(`Gói skill: ${Object.keys(loadRegistry().packs).join(', ')}  (${CMD} skills)`);
  console.log(`Profiles: ${Object.keys(PROFILES).join(', ')}`);
}

// ---------------------------------------------------------------- main
if (require.main === module) {
  const o = parseArgs(process.argv.slice(2));
  if (o.cmd === 'help') console.log(HELP);
  else if (o.cmd === 'version') console.log(PKG.version);
  else if (o.cmd === 'doctor') doctor(o);
  else if (o.cmd === 'list') list();
  else if (o.cmd === 'skills') listPacks();
  else if (o.cmd === 'skills-add') addSkills(o);
  else if (o.cmd === 'ui') {
    if (!fs.existsSync(path.join(o.dir, '.team'))) fail(`Chưa cài Agent Factory ở ${o.dir} — chạy ${CMD} trước.`);
    require('./ui').startUi({ dir: o.dir, port: o.port, open: o.open, chat: o.chat, handleSignals: true });
  }
  else install(o);
}

module.exports = { parseExternalRef, matchPacks, detectPacks, initialPacks, ROUTING, parseArgs, resolveOptions, mergeSettings, mergeClaudeMd, setFrontmatter, parseFrontmatter, selected, matchPacks, PROFILES };
