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
const REMEMBERED = ['profile', 'stack', 'worktree', 'advisor', 'devops', 'notify'];
const DEFAULTS = { profile: 'balanced', stack: null, worktree: false, advisor: null, devops: false, notify: false };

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
  skills               Liệt kê các gói skill chính thống trong registry.
  skills add <gói...>  Tải gói skill (ghim theo commit) từ GitHub vào .claude/skills/.

Tuỳ chọn:
  --dir <path>        Thư mục dự án (mặc định: thư mục hiện tại).
  --stack <a,b>       Chỉ cài skill stack khớp (vd: nextjs,fastapi,docker). "none" = không cài.
  --official-skills   Kèm theo --stack: tải luôn các gói skill chính thống khớp stack.
  --only <a,b>        Chỉ cài một số phần: ${PARTS.join(', ')}
  --profile <p>       Model theo vai trò: ${Object.keys(PROFILES).join(' | ')} (mặc định: balanced)
  --worktree          be-dev, fe-dev chạy trong git worktree riêng + worktree.baseRef = "head".
  --advisor <model>   Bật Advisor (advisorModel): ${ADVISOR_MODELS.join(' | ')}.
  --with-devops       Thêm devops-lead (CI/CD, môi trường, release; không tự deploy).
  --notify            Thông báo desktop khi Claude chờ bạn (Notification hook).
  --force             Ghi đè file template / skill đã tồn tại (trừ .team/; CLAUDE.md chỉ thay khối marker).
  --dry-run           Chỉ in kế hoạch, không ghi file, không tải gì.
  -h, --help | -v, --version
`;

// ---------------------------------------------------------------- args
function parseArgs(argv) {
  const o = { cmd: 'init', dir: process.cwd(), only: null, force: false, dryRun: false, officialSkills: false, packs: [], set: {} };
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
      case '--official-skills': o.officialSkills = true; break;
      case '--worktree': o.set.worktree = true; break;
      case '--with-devops': o.set.devops = true; break;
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
  if (o.cmd === 'init' && ['init', 'update', 'doctor', 'list', 'skills'].includes(rest[0])) o.cmd = rest.shift();
  if (o.cmd === 'skills') {
    const sub = rest[0] === 'add' || rest[0] === 'list' ? rest.shift() : 'list';
    if (sub === 'add') {
      o.cmd = 'skills-add';
      o.packs = rest.splice(0);
      if (!o.packs.length) fail(`Thiếu tên gói. Vd: ${CMD} skills add nextjs`);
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

function stackSkills() {
  return fs.readdirSync(path.join(TEMPLATE_DIR, '.claude', 'skills')).filter((d) => d.startsWith('stack-'));
}

function selected(file, o) {
  const part = partOf(file);
  if (o.only && part !== 'other' && !o.only.includes(part)) return false;
  if (file === '.claude/agents/devops-lead.md') return !!o.devops;
  const m = file.match(/^\.claude\/skills\/(stack-[^/]+)\//);
  if (m && o.devops && m[1] === 'stack-docker-devops') return true; // devops-lead preload
  if (m && o.stack) {
    if (o.stack.includes('none')) return false;
    return o.stack.some((s) => m[1].includes(s));
  }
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
    let md = applyConditionals(buf.toString('utf8'), o);
    const agent = file.match(/^\.claude\/agents\/(.+)\.md$/);
    if (agent) {
      const model = PROFILES[o.profile][agent[1]];
      if (model) md = setFrontmatter(md, 'model', model);
      if (o.worktree && ['be-dev', 'fe-dev'].includes(agent[1])) md = setFrontmatter(md, 'isolation', 'worktree');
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
  if (!o.dryRun) writeManifest(o.dir, next);
  report(plan, o);

  if (o.officialSkills) {
    if (!o.stack || o.stack.includes('none')) {
      console.log(`\n⚠ --official-skills cần --stack để biết tải gói nào. Xem: ${CMD} skills`);
    } else {
      const packs = matchPacks(o.stack);
      if (!packs.length) console.log(`\nKhông có gói skill chính thống nào khớp stack: ${o.stack.join(', ')}`);
      else addSkills({ ...o, packs });
    }
  }
}

function ensureGitignore(o) {
  const p = path.join(o.dir, '.gitignore');
  const want = ['.claude/worktrees/', '.claude/settings.local.json', '.team/activity.log'];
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
  console.log(`   profile=${o.profile}${o.stack ? ` stack=${o.stack.join(',')}` : ''}${o.worktree ? ' worktree=on' : ''}${o.devops ? ' devops=on' : ''}${o.notify ? ' notify=on' : ''}${o.advisor ? ` advisor=${o.advisor}` : ''}\n`);
  for (const { file, action } of plan) if (action !== 'skip') console.log(`  ${icon[action]} ${label[action].padEnd(18)} ${file}`);
  const counts = plan.reduce((m, p) => ((m[p.action] = (m[p.action] || 0) + 1), m), {});
  console.log('\n  ' + Object.entries(counts).map(([k, v]) => `${label[k]}: ${v}`).join(' · '));
  if (counts.conflict) console.log('  ⚠ Có file bạn đã chỉnh sửa — bản mới được ghi thành *.new, hãy so sánh và gộp thủ công.');
  if (o.dryRun) return console.log('\n  (dry-run: chưa ghi file nào)');
  console.log('\n✅ Xong! Mở phiên làm việc với PM:\n   claude\n   Sau đó gõ /team-kickoff <ý tưởng> hoặc /team-status');
}

// ---------------------------------------------------------------- official skills
function loadRegistry() {
  return JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8'));
}

function matchPacks(stack) {
  const reg = loadRegistry();
  return Object.entries(reg.packs)
    .filter(([id, p]) => reg.sources[p.skills[0].source].tier === 'official')
    .filter(([id, p]) => stack.some((s) => id === s || p.match.includes(s)))
    .map(([id]) => id);
}

function listPacks() {
  const reg = loadRegistry();
  console.log('Gói skill trong registry (ghim theo commit):\n');
  for (const [id, p] of Object.entries(reg.packs)) {
    const srcs = [...new Set(p.skills.map((s) => s.source))].map((k) => reg.sources[k]);
    const tier = srcs.every((s) => s.tier === 'official') ? 'official' : 'community';
    console.log(`  ${id.padEnd(14)} [${tier}] ${p.description}`);
    console.log(`  ${''.padEnd(14)} nguồn: ${srcs.map((s) => `${s.repo}@${s.ref.slice(0, 7)} (${s.license})`).join(', ')}`);
    console.log(`  ${''.padEnd(14)} skills: ${p.skills.map((s) => path.basename(s.path)).join(', ')}\n`);
  }
  console.log(`Cài: ${CMD} skills add <gói...>   (vd: ${CMD} skills add nextjs e2e)`);
  console.log('Hãy đọc nội dung skill trước khi dùng — skill bên thứ ba chạy với quyền của bạn.');
}

// Tải repo nguồn ở đúng commit đã ghim (cache trong thư mục tạm của hệ thống).
function fetchSource(src) {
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

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const name of fs.readdirSync(src)) {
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
  for (const id of o.packs) if (!reg.packs[id]) fail(`Không có gói "${id}". Xem: ${CMD} skills`);
  const manifest = readManifest(o.dir);
  manifest.skills = manifest.skills || {};
  const skillsDir = path.join(o.dir, '.claude', 'skills');
  let installed = 0;
  let failed = 0;

  console.log(`\n📦 ${o.dryRun ? '[dry-run] ' : ''}Cài gói skill: ${o.packs.join(', ')}`);
  for (const id of o.packs) {
    const pack = reg.packs[id];
    for (const s of pack.skills) {
      const src = reg.sources[s.source];
      const label = `${src.repo}/${s.path}@${src.ref.slice(0, 7)}`;
      if (o.dryRun) {
        console.log(`  + ${label}`);
        continue;
      }
      let root;
      try {
        root = fetchSource(src);
      } catch (e) {
        console.log(`  ✖ ${label}: ${e.message}`);
        failed++;
        continue;
      }
      const from = path.join(root, s.path);
      const skillMd = path.join(from, 'SKILL.md');
      if (!fs.existsSync(skillMd)) {
        console.log(`  ✖ ${label}: không có SKILL.md`);
        failed++;
        continue;
      }
      const fm = parseFrontmatter(fs.readFileSync(skillMd, 'utf8')) || {};
      const name = typeof fm.name === 'string' && /^[\w.-]+$/.test(fm.name) ? fm.name : path.basename(s.path);
      const dest = path.join(skillsDir, name);
      if (fs.existsSync(dest) && !o.force) {
        console.log(`  - bỏ qua ${name} (đã tồn tại, dùng --force để thay)`);
        continue;
      }
      fs.rmSync(dest, { recursive: true, force: true });
      copyDir(from, dest);
      // Giữ thông tin bản quyền: chép LICENSE của repo nếu skill không có sẵn.
      if (!fs.readdirSync(dest).some((f) => /^licen[cs]e/i.test(f))) {
        const lic = fs.readdirSync(root).find((f) => /^licen[cs]e/i.test(f));
        if (lic) fs.copyFileSync(path.join(root, lic), path.join(dest, 'LICENSE'));
      }
      const scripts = walk(dest).filter((f) => SCRIPT_EXT.test(f));
      manifest.skills[name] = { pack: id, repo: src.repo, ref: src.ref, path: s.path, license: src.license };
      installed++;
      console.log(`  + ${name.padEnd(42)} ← ${label}`);
      if (scripts.length) console.log(`    ⚠ có file thực thi, hãy đọc trước khi dùng: ${scripts.join(', ')}`);
    }
    if (pack.replaces && !o.dryRun && fs.existsSync(path.join(skillsDir, pack.replaces)))
      console.log(`  ℹ Gói "${id}" thay thế skill dự phòng ${pack.replaces} — có thể xoá .claude/skills/${pack.replaces} nếu muốn.`);
  }
  if (!o.dryRun) writeManifest(o.dir, manifest);
  console.log(`\n  đã cài: ${installed}${failed ? ` · lỗi: ${failed}` : ''}${o.dryRun ? ' (dry-run: chưa tải gì)' : ''}`);
  if (failed) process.exitCode = 1;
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
  console.log(`Skills (${sk.length - stackSkills().length}): ${sk.filter((s) => !s.startsWith('stack-')).join(', ')}`);
  console.log(`Stack skills: ${stackSkills().join(', ')}`);
  console.log(`Gói chính thống: ${Object.keys(loadRegistry().packs).join(', ')}  (${CMD} skills)`);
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
  else install(o);
}

module.exports = { parseArgs, resolveOptions, mergeSettings, mergeClaudeMd, setFrontmatter, parseFrontmatter, selected, matchPacks, PROFILES };
