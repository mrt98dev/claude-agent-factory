'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { mergeSettings, mergeClaudeMd, parseFrontmatter, PROFILES } = require('../bin/init.js');

const BIN = path.join(__dirname, '..', 'bin', 'init.js');
const TPL = path.join(__dirname, '..', 'templates');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'agent-factory-'));
const run = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });
const runEnv = (env, ...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
const read = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');

test('mọi agent/skill template có frontmatter hợp lệ', () => {
  for (const f of fs.readdirSync(path.join(TPL, '.claude/agents'))) {
    const fm = parseFrontmatter(fs.readFileSync(path.join(TPL, '.claude/agents', f), 'utf8'));
    assert.ok(fm && !fm.__error, `${f}: ${fm && fm.__error}`);
    assert.strictEqual(fm.name + '.md', f);
    assert.match(fm.tools, /\bSkill\b/, `${f} thiếu Skill`);
    assert.ok(PROFILES.balanced[fm.name], `${f} chưa có trong profile`);
  }
  for (const s of fs.readdirSync(path.join(TPL, '.claude/skills'))) {
    const fm = parseFrontmatter(fs.readFileSync(path.join(TPL, '.claude/skills', s, 'SKILL.md'), 'utf8'));
    assert.ok(fm && !fm.__error && fm.description, s);
    assert.strictEqual(fm.name, s);
  }
});

test('init cài đầy đủ và doctor sạch', () => {
  const d = tmp();
  fs.mkdirSync(path.join(d, '.git'));
  const r = run(d);
  assert.strictEqual(r.status, 0, r.stderr);
  for (const f of ['CLAUDE.md', '.claude/settings.json', '.claude/agents/pm.md', '.team/07-KNOWLEDGE.md', '.claude/hooks/team-status.js', '.claude/.agent-factory.json'])
    assert.ok(fs.existsSync(path.join(d, f)), f);
  assert.match(read(d, '.gitignore'), /\.claude\/worktrees\//);
  const doc = run('doctor', d);
  assert.strictEqual(doc.status, 0, doc.stdout);
});

test('--stack lọc skill stack, --profile/--worktree/--advisor biến đổi template', () => {
  const d = tmp();
  run(d, '--stack', 'fastapi,docker', '--profile', 'budget', '--worktree', '--advisor', 'opus');
  const stacks = fs.readdirSync(path.join(d, '.claude/skills')).filter((s) => s.startsWith('stack-'));
  assert.deepStrictEqual(stacks.sort(), ['stack-docker-devops', 'stack-python-fastapi']);
  assert.match(read(d, '.claude/agents/be-dev.md'), /^model: haiku$/m);
  assert.match(read(d, '.claude/agents/be-dev.md'), /^isolation: worktree$/m);
  assert.doesNotMatch(read(d, '.claude/agents/qa-tester.md'), /isolation/);
  const s = JSON.parse(read(d, '.claude/settings.json'));
  assert.strictEqual(s.advisorModel, 'opus');
  assert.strictEqual(s.worktree.baseRef, 'head');
});

test('--dry-run không ghi file', () => {
  const d = tmp();
  const r = run(d, '--dry-run');
  assert.match(r.stdout, /dry-run/);
  assert.deepStrictEqual(fs.readdirSync(d), []);
});

test('gộp settings.json và CLAUDE.md có sẵn, giữ dữ liệu người dùng', () => {
  const d = tmp();
  fs.mkdirSync(path.join(d, '.claude'));
  fs.writeFileSync(path.join(d, '.claude/settings.json'), JSON.stringify({ model: 'sonnet', permissions: { allow: ['Bash(npm test)'] } }));
  fs.writeFileSync(path.join(d, 'CLAUDE.md'), '# My project\nGiữ nguyên dòng này.\n');
  run(d);
  const s = JSON.parse(read(d, '.claude/settings.json'));
  assert.strictEqual(s.model, 'sonnet');
  assert.strictEqual(s.agent, 'pm');
  assert.ok(s.permissions.allow.includes('Bash(npm test)') && s.permissions.allow.includes('Read'));
  const md = read(d, 'CLAUDE.md');
  assert.match(md, /Giữ nguyên dòng này/);
  assert.strictEqual(md.match(/agent-factory:start/g).length, 1);
  run(d); // chạy lại không nhân bản block
  assert.strictEqual(read(d, 'CLAUDE.md').match(/agent-factory:start/g).length, 1);
});

test('update: ghi đè file chưa sửa, ghi .new cho file đã sửa, không đụng .team', () => {
  const d = tmp();
  run(d);
  fs.appendFileSync(path.join(d, '.claude/agents/be-dev.md'), '\nTuỳ biến riêng\n');
  fs.writeFileSync(path.join(d, '.team/00-PROJECT-CHARTER.md'), 'dữ liệu dự án');
  // giả lập template mới khác bản đã cài
  const manifest = JSON.parse(read(d, '.claude/.agent-factory.json'));
  fs.writeFileSync(path.join(d, '.claude/agents/fe-dev.md'), 'cũ');
  manifest.files['.claude/agents/fe-dev.md'] = require('crypto').createHash('sha256').update('cũ').digest('hex').slice(0, 16);
  fs.writeFileSync(path.join(d, '.claude/.agent-factory.json'), JSON.stringify(manifest));
  const r = run('update', d);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(read(d, '.claude/agents/fe-dev.md'), /name: fe-dev/);
  assert.match(read(d, '.claude/agents/be-dev.md'), /Tuỳ biến riêng/);
  assert.ok(fs.existsSync(path.join(d, '.claude/agents/be-dev.md.new')));
  assert.strictEqual(read(d, '.team/00-PROJECT-CHARTER.md'), 'dữ liệu dự án');
});

test('doctor bắt lỗi deny Agent(worker) và YAML sai', () => {
  const d = tmp();
  run(d);
  const p = path.join(d, '.claude/settings.json');
  const s = JSON.parse(fs.readFileSync(p, 'utf8'));
  s.permissions.deny.push('Agent(be-dev)');
  fs.writeFileSync(p, JSON.stringify(s));
  fs.writeFileSync(path.join(d, '.claude/agents/x.md'), '---\nname: x\ndescription: A: b\n---\n');
  const r = run('doctor', d);
  assert.strictEqual(r.status, 1);
  assert.match(r.stdout, /Agent\(be-dev\)/);
  assert.match(r.stdout, /chứa ": "/);
});

test('hooks chạy được và cho output hợp lệ', () => {
  const d = tmp();
  run(d);
  const env = { ...process.env, CLAUDE_PROJECT_DIR: d };
  const out = execFileSync(process.execPath, [path.join(d, '.claude/hooks/team-status.js')], { env, encoding: 'utf8' });
  assert.match(out, /questions waiting for the User: 0/);
  assert.match(out, /Tasks: none yet/);
  const input = JSON.stringify({ session_id: 't' + Date.now(), tool_input: { file_path: path.join(d, 'src/api/routes.ts') } });
  const r = execFileSync(process.execPath, [path.join(d, '.claude/hooks/team-sync-reminder.js')], { input, env, encoding: 'utf8' });
  assert.strictEqual(JSON.parse(r).hookSpecificOutput.hookEventName, 'PostToolUse');
  const r2 = execFileSync(process.execPath, [path.join(d, '.claude/hooks/team-sync-reminder.js')], { input: JSON.stringify({ tool_input: { file_path: path.join(d, 'README.md') } }), env, encoding: 'utf8' });
  assert.strictEqual(r2, '');
});

test('team-guard: chặn ghi .team sai quyền, code-reviewer chỉ đọc, không chặn ngoài team', () => {
  const d = tmp();
  run(d);
  const hook = path.join(d, '.claude/hooks/team-guard.js');
  const call = (agent_type, file) => {
    const out = execFileSync(process.execPath, [hook], { input: JSON.stringify({ agent_type, tool_name: 'Edit', tool_input: { file_path: path.join(d, file) } }), encoding: 'utf8' });
    return out ? JSON.parse(out).hookSpecificOutput.permissionDecision : 'allow';
  };
  assert.strictEqual(call('be-dev', '.team/04-ARCHITECTURE.md'), 'deny');
  assert.strictEqual(call('be-dev', '.team/05-TASK-BOARD.md'), 'allow');
  assert.strictEqual(call('be-dev', 'src/app.ts'), 'allow');
  assert.strictEqual(call('be-lead', '.team/04-ARCHITECTURE.md'), 'allow');
  assert.strictEqual(call('ba-lead', '.team/01-CLARIFICATIONS.md'), 'deny');
  assert.strictEqual(call('pm', '.team/01-CLARIFICATIONS.md'), 'allow');
  assert.strictEqual(call('code-reviewer', 'src/app.ts'), 'deny');
  assert.strictEqual(call(undefined, '.team/01-CLARIFICATIONS.md'), 'allow');
  assert.strictEqual(call('Explore', '.team/01-CLARIFICATIONS.md'), 'allow');
  assert.strictEqual(call('be-dev', '.claude/worktrees/x/.team/02-REQUIREMENTS-BA.md'), 'deny');
});

test('activity-log: ghi START/STOP vào .team/activity.log và đã gitignore', () => {
  const d = tmp();
  run(d);
  const hook = path.join(d, '.claude/hooks/activity-log.js');
  const env = { ...process.env, CLAUDE_PROJECT_DIR: d };
  execFileSync(process.execPath, [hook], { env, input: JSON.stringify({ hook_event_name: 'SubagentStart', agent_type: 'be-lead', agent_id: 'abcdef123456' }) });
  execFileSync(process.execPath, [hook], { env, input: JSON.stringify({ hook_event_name: 'SubagentStop', agent_type: 'be-lead', last_assistant_message: 'Done BE-01\nall tests pass' }) });
  const log = read(d, '.team/activity.log');
  assert.match(log, /START be-lead \(abcdef12\)/);
  assert.match(log, /STOP  be-lead — Done BE-01 all tests pass/);
  assert.match(read(d, '.gitignore'), /\.team\/activity\.log/);
  const s = JSON.parse(read(d, '.claude/settings.json'));
  assert.ok(s.permissions.ask.includes('Bash(git push *)'));
  assert.ok(s.hooks.SubagentStop && s.hooks.PreToolUse);
});

test('devops-lead tuỳ chọn: tắt mặc định, bật bằng --with-devops hoặc update sau', () => {
  const d = tmp();
  run(d, '--stack', 'nextjs');
  assert.ok(!fs.existsSync(path.join(d, '.claude/agents/devops-lead.md')));
  const pm = read(d, '.claude/agents/pm.md');
  assert.match(pm, /code-reviewer\)$/m);
  assert.doesNotMatch(pm, /devops-lead|\{\{/);
  assert.match(pm, /ask `tech-lead` to apply `release-handover`/);
  assert.doesNotMatch(read(d, 'CLAUDE.md'), /\{\{|pm` → `devops-lead/);
  assert.ok(fs.existsSync(path.join(d, '.team/08-RELEASE.md')));
  assert.strictEqual(run('doctor', d).status, 1); // không phải git repo, còn lại phải ổn
  // bật sau bằng update: pm.md chưa sửa → được cập nhật, stack-docker-devops được thêm cho preload
  const r = run('update', d, '--with-devops');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(d, '.claude/agents/devops-lead.md')));
  assert.ok(fs.existsSync(path.join(d, '.claude/skills/stack-docker-devops/SKILL.md')));
  const pm2 = read(d, '.claude/agents/pm.md');
  assert.match(pm2, /code-reviewer, devops-lead\)/);
  assert.match(pm2, /ask `devops-lead` to apply `release-handover`/);
  assert.match(pm2, /`devops-lead` \(CI\/CD, hosting\)/); // khối điều kiện inline
  assert.doesNotMatch(pm2, /ask `tech-lead` to apply/);
  assert.match(read(d, 'CLAUDE.md'), /`pm` → `devops-lead`/);
  fs.mkdirSync(path.join(d, '.git'));
  const doc = run('doctor', d);
  assert.strictEqual(doc.status, 0, doc.stdout);
  assert.match(doc.stdout, /12 agent/);
});

test('--notify thêm Notification hook; maxTurns cho worker; ask cho deploy', () => {
  const d = tmp();
  run(d, '--notify');
  const s = JSON.parse(read(d, '.claude/settings.json'));
  assert.match(s.hooks.Notification[0].hooks[0].command, /notify\.js/);
  for (const a of ['Bash(kubectl apply *)', 'Bash(terraform apply *)', 'Bash(npm publish *)']) assert.ok(s.permissions.ask.includes(a), a);
  assert.ok(!s.permissions.ask.some((a) => /\* \w+ \*/.test(a)), 'không dùng wildcard giữa pattern');
  assert.match(read(d, '.claude/agents/be-dev.md'), /^maxTurns: 100$/m);
  const out = execFileSync(process.execPath, [path.join(d, '.claude/hooks/notify.js')], { input: JSON.stringify({ message: 'Claude needs your permission' }), env: { ...process.env, AGENT_FACTORY_NOTIFY_DRY_RUN: '1' }, encoding: 'utf8' });
  assert.match(out, /Claude needs your permission/);
  const plain = tmp();
  run(plain);
  assert.strictEqual(JSON.parse(read(plain, '.claude/settings.json')).hooks.Notification, undefined);
});

test('format-on-edit: chỉ chạy formatter khi dự án đã cấu hình, bỏ qua .team', () => {
  const d = tmp();
  run(d);
  const hook = path.join(d, '.claude/hooks/format-on-edit.js');
  fs.writeFileSync(path.join(d, 'package.json'), '{"name":"x"}');
  fs.writeFileSync(path.join(d, 'a.ts'), 'const a=1');
  const call = (file) => execFileSync(process.execPath, [hook], { input: JSON.stringify({ tool_input: { file_path: file } }), encoding: 'utf8' });
  // chưa có config/binary → không làm gì
  call(path.join(d, 'a.ts'));
  assert.strictEqual(read(d, 'a.ts'), 'const a=1');
  // giả lập prettier cục bộ + config
  fs.mkdirSync(path.join(d, 'node_modules/.bin'), { recursive: true });
  const fake = path.join(d, 'node_modules/.bin/prettier');
  fs.writeFileSync(fake, '#!/bin/sh\nfor f; do last="$f"; done\necho "FORMATTED" >> "$last"\n');
  fs.chmodSync(fake, 0o755);
  fs.writeFileSync(path.join(d, '.prettierrc'), '{}');
  call(path.join(d, 'a.ts'));
  assert.match(read(d, 'a.ts'), /FORMATTED/);
  const before = read(d, '.team/05-TASK-BOARD.md');
  fs.renameSync(path.join(d, '.team/05-TASK-BOARD.md'), path.join(d, '.team/x.json'));
  call(path.join(d, '.team/x.json'));
  assert.doesNotMatch(read(d, '.team/x.json'), /FORMATTED/);
  assert.ok(before);
});

test('mergeSettings / mergeClaudeMd đơn vị', () => {
  assert.deepStrictEqual(mergeSettings({ a: [1], b: 'u' }, { a: [1, 2], b: 't', c: 3 }), { a: [1, 2], b: 'u', c: 3 });
  const tpl = 'x<!-- agent-factory:start -->NEW<!-- agent-factory:end -->';
  assert.strictEqual(mergeClaudeMd('A<!-- agent-factory:start -->OLD<!-- agent-factory:end -->B', tpl), 'A<!-- agent-factory:start -->NEW<!-- agent-factory:end -->B');
});

test('một bộ .team tiếng Anh; ngôn ngữ tài liệu theo Working language; update nhớ tuỳ chọn', () => {
  const d = tmp();
  run(d, '--profile', 'budget');
  assert.match(read(d, '.team/00-PROJECT-CHARTER.md'), /\*\*Working language:\*\* \(TBD/);
  assert.match(read(d, '.claude/agents/pm.md'), /reply to the User in the language they write in/);
  assert.match(read(d, '.claude/agents/be-lead.md'), /Working language/);
  for (const f of [...fs.readdirSync(path.join(d, '.claude/agents')).map((x) => `.claude/agents/${x}`), 'CLAUDE.md'])
    assert.doesNotMatch(read(d, f), /\{\{/, f);
  assert.strictEqual(run(d, '--lang', 'en').status, 1); // tuỳ chọn đã bỏ
  // update không truyền cờ → giữ budget, không file nào bị coi là đã sửa
  const r = run('update', d);
  assert.doesNotMatch(r.stdout, /\.new/);
  assert.match(read(d, '.claude/agents/be-dev.md'), /^model: haiku$/m);
  // hook: chưa đặt ngôn ngữ → nhắc PM; đã đặt → báo ngôn ngữ
  const env = { ...process.env, CLAUDE_PROJECT_DIR: d };
  const hook = path.join(d, '.claude/hooks/team-status.js');
  assert.match(execFileSync(process.execPath, [hook], { env, encoding: 'utf8' }), /Working language: not set/);
  const charter = path.join(d, '.team/00-PROJECT-CHARTER.md');
  fs.writeFileSync(charter, fs.readFileSync(charter, 'utf8').replace(/\*\*Working language:\*\*.*/, '**Working language:** Vietnamese'));
  assert.match(execFileSync(process.execPath, [hook], { env, encoding: 'utf8' }), /Working language for \.team\/ documents: Vietnamese/);
});

test('registry hợp lệ: mọi pack trỏ tới source có ref ghim 40 ký tự', () => {
  const reg = JSON.parse(fs.readFileSync(path.join(TPL, '.claude/skills/skill-bootstrapper/registry.json'), 'utf8'));
  for (const [k, s] of Object.entries(reg.sources)) assert.match(s.ref, /^[0-9a-f]{40}$/, k);
  for (const [id, p] of Object.entries(reg.packs)) {
    assert.ok(p.skills.length && p.match.length && p.description, id);
    for (const s of p.skills) assert.ok(reg.sources[s.source], `${id}: ${s.source}`);
  }
});

test('skills add: tải đúng commit ghim từ git, ghi manifest, cảnh báo script, giữ LICENSE', () => {
  const base = tmp();
  const repo = path.join(base, 'acme', 'skills.git');
  fs.mkdirSync(path.join(repo, 'skills', 'good-skill'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'skills', 'good-skill', 'SKILL.md'), '---\nname: acme-good\ndescription: test skill\n---\nbody\n');
  fs.writeFileSync(path.join(repo, 'skills', 'good-skill', 'run.sh'), 'echo hi\n');
  fs.writeFileSync(path.join(repo, 'LICENSE'), 'MIT License\n');
  const g = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
  g('init', '-q'); g('add', '.'); g('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'init');
  const ref = g('rev-parse', 'HEAD').trim();
  const regFile = path.join(base, 'registry.json');
  fs.writeFileSync(regFile, JSON.stringify({
    sources: { acme: { repo: 'acme/skills', ref, license: 'MIT', tier: 'official' } },
    packs: { acme: { description: 'x', match: ['acme'], skills: [{ source: 'acme', path: 'skills/good-skill' }] } },
  }));
  const env = { AGENT_FACTORY_REGISTRY: regFile, AGENT_FACTORY_GIT_BASE: 'file://' + base + '/' };
  const d = tmp();
  run(d);
  const r = runEnv(env, 'skills', 'add', 'acme', '--dir', d);
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(read(d, '.claude/skills/acme-good/SKILL.md'), /name: acme-good/);
  assert.match(read(d, '.claude/skills/acme-good/LICENSE'), /MIT/);
  assert.match(r.stdout, /run\.sh/);
  const m = JSON.parse(read(d, '.claude/.agent-factory.json'));
  assert.deepStrictEqual(m.skills['acme-good'], { pack: 'acme', repo: 'acme/skills', ref, path: 'skills/good-skill', license: 'MIT' });
  const again = runEnv(env, 'skills', 'add', 'acme', '--dir', d);
  assert.match(again.stdout, /bỏ qua acme-good/);
  assert.strictEqual(runEnv(env, 'skills', 'add', 'nope', '--dir', d).status, 1);
  // init --stack acme --official-skills cài luôn gói khớp
  const d2 = tmp();
  const r2 = runEnv(env, d2, '--stack', 'acme', '--official-skills');
  assert.strictEqual(r2.status, 0, r2.stdout + r2.stderr);
  assert.ok(fs.existsSync(path.join(d2, '.claude/skills/acme-good/SKILL.md')));
  assert.strictEqual(runEnv(env, 'doctor', d2).stdout.includes('1 từ gói chính thống'), true);
});
