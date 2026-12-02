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
const CFG = fs.mkdtempSync(path.join(os.tmpdir(), 'af-cfg-'));
process.env.CLAUDE_CONFIG_DIR = CFG; // không đọc ~/.claude thật của máy dev
process.env.AGENT_FACTORY_NO_FETCH = '1'; // init mặc định không tải skill từ GitHub trong test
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

test('activity-log: ghi brief/report/user/reply vào activity.jsonl + activity.log', () => {
  const d = tmp();
  run(d);
  const hook = path.join(d, '.claude/hooks/activity-log.js');
  const env = { ...process.env, CLAUDE_PROJECT_DIR: d };
  const fire = (o) => execFileSync(process.execPath, [hook], { env, input: JSON.stringify({ session_id: 's1', ...o }) });
  fire({ hook_event_name: 'UserPromptSubmit', prompt: 'Build login' });
  fire({ hook_event_name: 'PreToolUse', tool_name: 'Agent', agent_type: 'pm', tool_use_id: 't1', tool_input: { subagent_type: 'be-lead', description: 'BE-01 login API', prompt: 'Implement POST /login' } });
  fire({ hook_event_name: 'SubagentStart', agent_type: 'be-lead', agent_id: 'abcdef123456' });
  fire({ hook_event_name: 'PreToolUse', tool_name: 'Agent', agent_type: 'be-lead', tool_use_id: 't2', tool_input: { subagent_type: 'be-dev', description: 'BE-01', prompt: 'code it' } });
  fire({ hook_event_name: 'PostToolUse', tool_name: 'Agent', agent_type: 'be-lead', tool_use_id: 't2', tool_input: { subagent_type: 'be-dev' }, tool_response: { content: [{ type: 'text', text: 'Done, tests pass' }] } });
  fire({ hook_event_name: 'SubagentStop', agent_type: 'be-lead', last_assistant_message: 'BE-01 ready for review' });
  fire({ hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_use_id: 't1', tool_input: { subagent_type: 'be-lead' }, tool_response: 'BE-01 ready for review' });
  fire({ hook_event_name: 'Stop', last_assistant_message: 'Login API is done.' });
  fire({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } }); // bỏ qua
  const recs = read(d, '.team/activity.jsonl').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepStrictEqual(recs.map((r) => r.type), ['user', 'brief', 'start', 'brief', 'report', 'stop', 'report', 'reply']);
  assert.deepStrictEqual([recs[1].from, recs[1].to, recs[1].text], ['pm', 'be-lead', 'Implement POST /login']);
  assert.deepStrictEqual([recs[3].from, recs[3].to], ['be-lead', 'be-dev']);
  assert.deepStrictEqual([recs[4].from, recs[4].to, recs[4].text], ['be-dev', 'be-lead', 'Done, tests pass']);
  assert.deepStrictEqual([recs[6].from, recs[6].to], ['be-lead', 'pm']);
  assert.strictEqual(recs[7].text, 'Login API is done.');
  const log = read(d, '.team/activity.log');
  assert.match(log, /BRIEF pm → be-lead: BE-01 login API/);
  assert.match(log, /REPORT be-dev → be-lead: Done, tests pass/);
  assert.match(read(d, '.gitignore'), /\.team\/activity\.jsonl/);
  const s = JSON.parse(read(d, '.claude/settings.json'));
  assert.ok(s.permissions.ask.includes('Bash(git push *)'));
  assert.ok(s.hooks.SubagentStop && s.hooks.UserPromptSubmit && s.hooks.Stop);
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

test('registry hợp lệ: nguồn từ xa ghim commit 40 ký tự, gói của team trỏ tới skill có thật trong kit', () => {
  const reg = JSON.parse(fs.readFileSync(path.join(TPL, '.claude/skills/skill-bootstrapper/registry.json'), 'utf8'));
  for (const [k, src] of Object.entries(reg.sources)) assert.ok(src.ref === 'bundled' || /^[0-9a-f]{40}$/.test(src.ref), k);
  for (const [id, p] of Object.entries(reg.packs)) {
    assert.ok(p.skills.length && p.match.length && p.description, id);
    for (const sk of p.skills) {
      assert.ok(reg.sources[sk.source], `${id}: ${sk.source}`);
      if (reg.sources[sk.source].ref === 'bundled') {
        const fm = parseFrontmatter(fs.readFileSync(path.join(TPL, 'stack-skills', sk.path, 'SKILL.md'), 'utf8'));
        assert.ok(fm && !fm.__error && fm.name === sk.path, sk.path);
      }
    }
  }
  assert.ok(reg.autoInstall.minInstalls >= 1000 && reg.autoInstall.trustedOwners.includes('anthropics') && !reg.autoInstall.trustedOwners.includes('obra'));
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

test('statusline: hiện agent đang làm, task, câu hỏi; không ghi đè statusLine riêng của user', () => {
  const d = tmp();
  run(d);
  assert.match(JSON.parse(read(d, '.claude/settings.json')).statusLine.command, /statusline\.js/);
  const log = path.join(d, '.team/activity.jsonl');
  const w = (o) => fs.appendFileSync(log, JSON.stringify(o) + '\n');
  w({ type: 'brief', from: 'pm', to: 'be-lead', toolUseId: 'a' });
  w({ type: 'brief', from: 'be-lead', to: 'be-dev', toolUseId: 'b' });
  w({ type: 'brief', from: 'be-lead', to: 'be-dev', toolUseId: 'c' });
  w({ type: 'brief', from: 'pm', to: 'qa-lead', toolUseId: 'd' });
  w({ type: 'report', from: 'qa-lead', to: 'pm', toolUseId: 'd' });
  const out = execFileSync(process.execPath, [path.join(d, '.claude/hooks/statusline.js')], { input: '{}', env: { ...process.env, CLAUDE_PROJECT_DIR: d }, encoding: 'utf8' });
  assert.strictEqual(out, '🏭 be-lead → be-dev×2');
  const cfg = fs.mkdtempSync(path.join(os.tmpdir(), 'af-cfg2-'));
  fs.writeFileSync(path.join(cfg, 'settings.json'), JSON.stringify({ statusLine: { type: 'command', command: 'mine' } }));
  const d2 = tmp();
  const r = spawnSync(process.execPath, [BIN, d2], { encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: cfg } });
  assert.match(r.stdout, /statusLine riêng/);
  assert.strictEqual(JSON.parse(read(d2, '.claude/settings.json')).statusLine, undefined);
  const d3 = tmp();
  run(d3, '--no-statusline');
  assert.strictEqual(JSON.parse(read(d3, '.claude/settings.json')).statusLine, undefined);
});

test('pm-chat: parse stream-json và chạy một lượt với claude giả', async () => {
  const { PmChat, parseStreamMessage } = require('../bin/pm-chat.js');
  assert.deepStrictEqual(parseStreamMessage({ type: 'system', subtype: 'init', session_id: 'S1', model: 'm' }), [{ kind: 'session', sessionId: 'S1', model: 'm' }]);
  assert.deepStrictEqual(parseStreamMessage({ type: 'assistant', parent_tool_use_id: 'x', message: { content: [{ type: 'text', text: 'sub' }] } }), []);
  const tool = parseStreamMessage({ type: 'assistant', parent_tool_use_id: null, message: { content: [{ type: 'tool_use', name: 'Agent', input: { subagent_type: 'be-lead', description: 'BE-01' } }] } });
  assert.strictEqual(tool[0].summary, '→ be-lead: BE-01');
  const auth = parseStreamMessage({ type: 'result', subtype: 'success', result: 'Not logged in · Please run /login' });
  assert.strictEqual(auth[0].kind, 'error');
  assert.strictEqual(auth[1].ok, false);

  const d = tmp();
  run(d);
  const fake = path.join(d, 'fake-claude.js');
  fs.writeFileSync(fake, `#!/usr/bin/env node
const a = process.argv.slice(2);
require('fs').writeFileSync(${JSON.stringify(path.join(d, 'args.json'))}, JSON.stringify(a));
const out = (o) => console.log(JSON.stringify(o));
out({ type: 'system', subtype: 'init', session_id: 'SESS-1', model: 'opus' });
out({ type: 'assistant', parent_tool_use_id: null, message: { content: [{ type: 'text', text: 'Hi, I am the PM.' }] } });
out({ type: 'result', subtype: 'success', is_error: false, result: 'Hi', total_cost_usd: 0.01, usage: { input_tokens: 10, output_tokens: 5 } });
`);
  fs.chmodSync(fake, 0o755);
  const events = [];
  const chat = new PmChat({ dir: d, bin: fake, onEvent: (e) => events.push(e) });
  chat.connect('http://127.0.0.1:1', 'tok');
  assert.strictEqual(chat.available, true);
  const done = new Promise((res) => { const i = setInterval(() => { if (events.some((e) => e.kind === 'busy' && !e.busy)) { clearInterval(i); res(); } }, 20); });
  chat.send('hello');
  assert.throws(() => chat.send('again'), /still working/);
  await done;
  assert.deepStrictEqual(events.map((e) => e.kind), ['user', 'busy', 'session', 'pm', 'done', 'busy']);
  assert.strictEqual(chat.sessionId, 'SESS-1');
  const args = JSON.parse(read(d, 'args.json'));
  assert.deepStrictEqual(args.slice(0, 4), ['-p', 'hello', '--agent', 'pm']);
  assert.ok(args.includes('--permission-prompt-tool') && args.includes('mcp__agent_factory_ui__approve'));
  assert.ok(!args.includes('--resume'));
  chat.close();
});

test('ui server: state/stream, chặn Host lạ và thiếu token, chuyển quyết định permission', async () => {
  const { startUi } = require('../bin/ui.js');
  const d = tmp();
  run(d);
  fs.writeFileSync(path.join(d, '.team/activity.jsonl'), JSON.stringify({ type: 'user', from: 'user', to: 'pm', text: 'hi' }) + '\n');
  process.env.AF_CLAUDE_BIN = path.join(d, 'no-such-claude');
  const ui = startUi({ dir: d, port: 0, open: false, log: () => {} });
  delete process.env.AF_CLAUDE_BIN;
  await new Promise((r) => ui.server.listening ? r() : ui.server.once('listening', r));
  const port = ui.server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const H = { Host: `localhost:${port}` };
  const http = require('http');
  const req = (method, p, headers = {}, body) => new Promise((res, rej) => {
    const r = http.request(base + p, { method, headers: { ...H, ...headers } }, (resp) => { let b = ''; resp.on('data', (c) => (b += c)); resp.on('end', () => res({ status: resp.statusCode, body: b })); });
    r.on('error', rej); r.end(body);
  });
  try {
    const st = JSON.parse((await req('GET', '/api/state')).body);
    assert.strictEqual(st.events.length, 1);
    assert.ok(st.team.agents.some((a) => a.name === 'pm' && a.model === 'opus'));
    assert.strictEqual(st.chat.available, false);
    assert.strictEqual((await req('GET', '/api/state', { Host: 'evil.example:80' })).status, 403);
    assert.strictEqual((await req('POST', '/api/chat', {}, '{"message":"x"}')).status, 403);
    const html = (await req('GET', '/')).body;
    assert.ok(html.includes(ui.token) && html.includes("CHAT = 'missing'"));
    // permission round trip through the MCP server
    const { spawn } = require('child_process');
    const mcp = spawn(process.execPath, [path.join(__dirname, '..', 'bin', 'permission-mcp.js')], { env: { ...process.env, AF_UI_URL: base, AF_UI_TOKEN: ui.token } });
    let out = '';
    mcp.stdout.on('data', (c) => (out += c));
    mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n');
    mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'approve', arguments: { tool_name: 'Bash', input: { command: 'npm test' } } } }) + '\n');
    let pend = [];
    for (let i = 0; i < 100 && !pend.length; i++) { await new Promise((r) => setTimeout(r, 30)); pend = JSON.parse((await req('GET', '/api/state')).body).permissions; }
    assert.strictEqual(pend[0].tool, 'Bash');
    assert.strictEqual((await req('POST', '/api/chat/permission', {}, JSON.stringify({ id: pend[0].id, allow: true }))).status, 403); // no token
    const ans = await req('POST', '/api/chat/permission', { 'x-ui-token': ui.token, 'Content-Type': 'application/json' }, JSON.stringify({ id: pend[0].id, allow: false }));
    assert.strictEqual(ans.status, 200);
    for (let i = 0; i < 100 && !out.includes('"id":2'); i++) await new Promise((r) => setTimeout(r, 30));
    mcp.kill();
    const result = JSON.parse(JSON.parse(out.trim().split('\n').pop()).result.content[0].text);
    assert.strictEqual(result.behavior, 'deny');
  } finally {
    ui.stop();
  }
});

test('model routing: floor/ceiling theo profile, chặn model ngoài khoảng, cột Model, ghi model vào log', () => {
  const d = tmp();
  run(d, '--profile', 'budget');
  const skill = read(d, '.claude/skills/model-routing/SKILL.md');
  assert.match(skill, /floor `haiku`, ceiling `sonnet`/);
  assert.doesNotMatch(skill, /\{\{/);
  let deny = JSON.parse(read(d, '.claude/settings.json')).permissions.deny;
  assert.deepStrictEqual(deny.filter((x) => x.startsWith('Agent')), ['Agent(model:opus)', 'Agent(model:fable)']);
  for (const a of ['pm', 'be-lead', 'fe-lead', 'qa-lead']) assert.match(read(d, `.claude/agents/${a}.md`), /^  - model-routing$/m, a);
  assert.match(read(d, '.team/05-TASK-BOARD.md'), /\| Task ID \| Branch \/ Owner \| Description \| Model \|/);
  // đổi profile bằng update → thay quy tắc, không cộng dồn
  run('update', d, '--profile', 'quality');
  deny = JSON.parse(read(d, '.claude/settings.json')).permissions.deny;
  assert.deepStrictEqual(deny.filter((x) => x.startsWith('Agent')), ['Agent(model:haiku)', 'Agent(model:fable)']);
  assert.match(read(d, '.claude/skills/model-routing/SKILL.md'), /floor `sonnet`, ceiling `opus`/);
  // model mặc định trong file agent luôn nằm trong khoảng của profile
  const { PROFILES, ROUTING } = require('../bin/init.js');
  const tiers = ['haiku', 'sonnet', 'opus', 'fable'];
  for (const [p, models] of Object.entries(PROFILES)) for (const [a, m] of Object.entries(models))
    assert.ok(tiers.indexOf(m) >= tiers.indexOf(ROUTING[p].floor) && tiers.indexOf(m) <= tiers.indexOf(ROUTING[p].ceiling), `${p}/${a}=${m}`);
  // hook ghi model đã chọn cho từng brief
  execFileSync(process.execPath, [path.join(d, '.claude/hooks/activity-log.js')], { env: { ...process.env, CLAUDE_PROJECT_DIR: d }, input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Agent', agent_type: 'be-lead', tool_input: { subagent_type: 'be-dev', model: 'haiku', description: 'rename', prompt: 'x' } }) });
  assert.strictEqual(JSON.parse(read(d, '.team/activity.jsonl').trim()).model, 'haiku');
  assert.match(read(d, '.team/activity.log'), /be-lead → be-dev \[haiku\]/);
});

test('gitnexus mặc định: .mcp.json, tool MCP chỉ cho lead/reviewer, trigger tự động, trạng thái index; tắt bằng --no-gitnexus', () => {
  const plain = tmp();
  run(plain, '--no-gitnexus');
  assert.ok(!fs.existsSync(path.join(plain, '.mcp.json')));
  assert.ok(!fs.existsSync(path.join(plain, '.claude/skills/code-graph')));
  assert.doesNotMatch(read(plain, '.claude/skills/code-review/SKILL.md'), /gitnexus|code graph|\{\{/i);
  assert.doesNotMatch(read(plain, '.claude/agents/tech-lead.md'), /code-graph|\{\{/);

  const d = tmp();
  fs.writeFileSync(path.join(d, '.mcp.json'), JSON.stringify({ mcpServers: { other: { command: 'x' } } }));
  execFileSync('git', ['-C', d, 'init', '-q']);
  const r = run(d);
  assert.match(r.stdout, /PolyForm Noncommercial/);
  const mcp = JSON.parse(read(d, '.mcp.json'));
  assert.ok(mcp.mcpServers.other, 'giữ server MCP có sẵn');
  assert.deepStrictEqual(mcp.mcpServers.gitnexus.args, ['-y', 'gitnexus@1.6.12', 'mcp']);
  for (const a of ['tech-lead', 'code-reviewer', 'be-lead', 'fe-lead']) assert.match(read(d, `.claude/agents/${a}.md`), /^tools:.*mcp__gitnexus__impact/m, a);
  for (const a of ['be-dev', 'fe-dev', 'qa-tester', 'pm']) assert.doesNotMatch(read(d, `.claude/agents/${a}.md`), /gitnexus/, a);
  assert.match(read(d, '.claude/skills/code-graph/SKILL.md'), /gitnexus@1\.6\.12 analyze --skip-agents-md --skip-skills/);
  assert.match(read(d, '.claude/skills/code-review/SKILL.md'), /Impact first/);
  const s = JSON.parse(read(d, '.claude/settings.json'));
  assert.ok(s.permissions.allow.includes('mcp__gitnexus__detect_changes'));
  assert.ok(s.permissions.deny.includes('mcp__gitnexus__rename'));
  assert.match(read(d, '.gitignore'), /^\.gitnexus\/$/m);
  // trạng thái index trong SessionStart
  const hook = (dir) => execFileSync(process.execPath, [path.join(dir, '.claude/hooks/team-status.js')], { env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' });
  assert.match(hook(d), /Code graph: not indexed yet/);
  fs.mkdirSync(path.join(d, '.gitnexus'));
  fs.writeFileSync(path.join(d, '.gitnexus/db'), 'x');
  assert.match(hook(d), /indexed and up to date/);
  const old = new Date(Date.now() - 3600e3);
  fs.utimesSync(path.join(d, '.gitnexus/db'), old, old);
  execFileSync('git', ['-C', d, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'x']);
  assert.match(hook(d), /Code graph: stale/);
  assert.doesNotMatch(hook(plain), /Code graph/);
  // update nhớ tuỳ chọn (kể cả khi đã tắt); doctor bắt hook của GitNexus
  run('update', plain);
  assert.ok(!fs.existsSync(path.join(plain, '.mcp.json')));
  run('update', d);
  assert.match(read(d, '.claude/agents/tech-lead.md'), /mcp__gitnexus__impact/);
  const sp = path.join(d, '.claude/settings.local.json');
  fs.writeFileSync(sp, JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Grep', hooks: [{ type: 'command', command: 'npx gitnexus hook' }] }] } }));
  assert.match(run('doctor', d).stdout, /hook của GitNexus/);
});

test('không cài sẵn skill stack: init chỉ có find-skills; cài sau bằng skills add / --detect / --stack', () => {
  const base = tmp();
  const mk = (name, files) => {
    const repo = path.join(base, 'org', name + '.git');
    for (const [f, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), c); }
    const g = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
    g('init', '-q'); g('add', '.'); g('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'i');
    return g('rev-parse', 'HEAD').trim();
  };
  const r1 = mk('skills', { 'skills/find-skills/SKILL.md': '---\nname: find-skills\ndescription: find\n---\n' });
  const r2 = mk('web', { 'skills/next/SKILL.md': '---\nname: next-pack\ndescription: next\n---\n', LICENSE: 'MIT' });
  const regFile = path.join(base, 'registry.json');
  const real = JSON.parse(fs.readFileSync(path.join(TPL, '.claude/skills/skill-bootstrapper/registry.json'), 'utf8'));
  fs.writeFileSync(regFile, JSON.stringify({
    trustedOwners: ['org'],
    sources: { a: { repo: 'org/skills', ref: r1, license: 'MIT', tier: 'official' }, b: { repo: 'org/web', ref: r2, license: 'MIT', tier: 'official' }, bundled: real.sources.bundled },
    packs: {
      'find-skills': { description: 'x', match: ['find-skills'], always: true, skills: [{ source: 'a', path: 'skills/find-skills' }] },
      nextjs: { description: 'x', match: ['nextjs'], detect: { deps: ['next'] }, skills: [{ source: 'b', path: 'skills/next' }] },
      nestjs: real.packs.nestjs,
      docker: real.packs.docker,
      fastapi: real.packs.fastapi,
    },
  }));
  const env = { AGENT_FACTORY_REGISTRY: regFile, AGENT_FACTORY_GIT_BASE: 'file://' + base + '/', AGENT_FACTORY_NO_FETCH: '0' };
  const ls = (d) => fs.readdirSync(path.join(d, '.claude/skills')).filter((x) => !TEAM_SKILLS.includes(x)).sort();
  const TEAM_SKILLS = fs.readdirSync(path.join(TPL, '.claude/skills'));
  // dự án có code Next + Express + Docker: init KHÔNG cài skill stack nào, chỉ find-skills
  const d = tmp();
  fs.writeFileSync(path.join(d, 'package.json'), JSON.stringify({ dependencies: { next: '15', express: '4' } }));
  fs.writeFileSync(path.join(d, 'Dockerfile'), 'FROM node');
  assert.strictEqual(runEnv(env, d).status, 0);
  assert.deepStrictEqual(ls(d), ['find-skills']);
  assert.ok(!fs.existsSync(path.join(d, 'stack-skills')), 'không chép thư mục nguồn vào dự án');
  // sau khi chốt stack: --detect cài đúng các gói khớp code (gói từ xa + gói của team kèm kit)
  const r = runEnv(env, 'skills', 'add', '--detect', '--dir', d);
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.deepStrictEqual(ls(d), ['find-skills', 'next-pack', 'stack-docker-devops', 'stack-nodejs-nestjs-pg']);
  // gói của team không cần mạng, cài theo tên
  runEnv(env, 'skills', 'add', 'fastapi', '--dir', d);
  assert.ok(fs.existsSync(path.join(d, '.claude/skills/stack-python-fastapi/SKILL.md')));
  // --stack lúc init: đã biết stack thì cài luôn
  const d2 = tmp();
  runEnv(env, d2, '--stack', 'nestjs');
  assert.deepStrictEqual(ls(d2), ['find-skills', 'stack-nodejs-nestjs-pg']);
  // --no-official-skills: không tải gì từ xa
  const d3 = tmp();
  runEnv(env, d3, '--no-official-skills');
  assert.deepStrictEqual(ls(d3), []);
  // lỗi mạng khi tự cài không làm hỏng init
  const badReg = path.join(base, 'bad.json');
  const reg = JSON.parse(fs.readFileSync(regFile, 'utf8'));
  reg.sources.a.ref = 'f'.repeat(40);
  fs.writeFileSync(badReg, JSON.stringify(reg));
  const d4 = tmp();
  const r4 = runEnv({ ...env, AGENT_FACTORY_REGISTRY: badReg }, d4);
  assert.strictEqual(r4.status, 0);
  assert.match(r4.stdout, /chưa tải được/);
});

test('skill từ skills.sh: tự cài khi đủ lượt cài và (không có file thực thi hoặc nguồn uy tín); còn lại cần add-any', () => {
  const base = tmp();
  const mk = (owner, name, files) => {
    const repo = path.join(base, owner, name + '.git');
    for (const [f, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), c); }
    const g = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
    g('init', '-q'); g('add', '.'); g('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'i');
    return g('rev-parse', 'HEAD').trim();
  };
  const sha = mk('anyone', 'tools', {
    'skills/tailwind/SKILL.md': '---\nname: tailwind-tips\ndescription: t\n---\n',
    'skills/scripted/SKILL.md': '---\nname: scripted\ndescription: s\n---\n',
    'skills/scripted/run.sh': 'echo hi',
    LICENSE: 'MIT License',
  });
  mk('tiny', 'stuff', { 'SKILL.md': '---\nname: tiny-skill\ndescription: r\n---\n' });
  const api = path.join(base, 'search.json');
  fs.writeFileSync(api, JSON.stringify({ skills: [
    { id: 'anyone/tools/tailwind', source: 'anyone/tools', skillId: 'tailwind', name: 'tailwind', installs: 52000 },
    { id: 'anyone/tools/scripted', source: 'anyone/tools', skillId: 'scripted', name: 'scripted', installs: 90000 },
    { id: 'tiny/stuff/stuff', source: 'tiny/stuff', skillId: 'stuff', name: 'stuff', installs: 42 },
    { id: 'bigco/kit/runner', source: 'bigco/kit', skillId: 'runner', name: 'runner', installs: 5000 },
  ] }));
  const regFile = path.join(base, 'registry.json');
  fs.writeFileSync(regFile, JSON.stringify({ autoInstall: { minInstalls: 1000, trustedOwners: ['bigco'] }, sources: {}, packs: {} }));
  mk('bigco', 'kit', { 'skills/runner/SKILL.md': '---\\nname: runner\\ndescription: r\\n---\\n', 'skills/runner/go.py': 'print(1)' });
  const env = { AGENT_FACTORY_REGISTRY: regFile, AGENT_FACTORY_GIT_BASE: 'file://' + base + '/', AGENT_FACTORY_SKILLS_API: 'file://' + api };
  const d = tmp();
  run(d, '--no-official-skills');
  // phổ biến, không có script → tự cài, ghim commit, ghi lượt cài
  const ok = runEnv(env, 'skills', 'add', 'anyone/tools@tailwind', '--dir', d);
  assert.strictEqual(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(read(d, '.claude/skills/tailwind-tips/LICENSE'), /MIT/);
  const m = JSON.parse(read(d, '.claude/.agent-factory.json')).skills['tailwind-tips'];
  assert.deepStrictEqual([m.repo, m.ref, m.path, m.installs], ['anyone/tools', sha, 'skills/tailwind', 52000]);
  // ít lượt cài → từ chối
  const few = runEnv(env, 'skills', 'add', 'tiny/stuff', '--dir', d);
  assert.strictEqual(few.status, 2);
  assert.match(few.stderr, /42 lượt cài/);
  assert.match(few.stderr, /add-any tiny\/stuff/);
  // không có trên skills.sh → từ chối
  assert.strictEqual(runEnv(env, 'skills', 'add', 'anyone/tools@nope', '--dir', d).status, 2);
  // phổ biến nhưng có file thực thi → từ chối
  const sc = runEnv(env, 'skills', 'add', 'anyone/tools@scripted', '--dir', d);
  assert.strictEqual(sc.status, 2);
  assert.match(sc.stdout, /có file thực thi \(run\.sh\) và "anyone" không thuộc nguồn uy tín/);
  // nguồn uy tín: có file thực thi vẫn tự cài (kèm cảnh báo)
  const tr = runEnv(env, 'skills', 'add', 'bigco/kit@runner', '--dir', d);
  assert.strictEqual(tr.status, 0, tr.stdout + tr.stderr);
  assert.match(tr.stdout, /có file thực thi, hãy đọc trước khi dùng: go\.py/);
  assert.ok(fs.existsSync(path.join(d, '.claude/skills/runner/go.py')));
  assert.ok(!fs.existsSync(path.join(d, '.claude/skills/scripted')));
  // --min-installs hạ ngưỡng; add-any khi người dùng đã duyệt
  assert.strictEqual(runEnv(env, 'skills', 'add', 'tiny/stuff', '--min-installs', '10', '--dir', d).status, 0);
  assert.strictEqual(runEnv(env, 'skills', 'add-any', 'anyone/tools@scripted', '--dir', d).status, 0);
  assert.ok(fs.existsSync(path.join(d, '.claude/skills/scripted/run.sh')));
  const { parseExternalRef } = require('../bin/init.js');
  assert.strictEqual(parseExternalRef('https://github.com/a/b/tree/main/skills/x').slug, 'x');
  const s = JSON.parse(read(d, '.claude/settings.json'));
  assert.ok(s.permissions.allow.includes('Bash(npx -y @mrt98dev/claude-agent-factory@latest skills add *)'));
  assert.ok(s.permissions.ask.includes('Bash(npx -y @mrt98dev/claude-agent-factory@latest skills add-any *)'));
  assert.ok(s.permissions.ask.includes('Bash(npx skills add *)'));
});

test('lịch sử tài liệu: lưu bản cũ, ghi sự kiện, nhắc tăng version và ghi CHANGELOG', () => {
  const d = tmp();
  run(d);
  const hook = path.join(d, '.claude/hooks/doc-history.js');
  const doc = path.join(d, '.team/04-ARCHITECTURE.md');
  const fire = (event, agent, file = doc) => {
    const out = execFileSync(process.execPath, [hook], { input: JSON.stringify({ hook_event_name: event, agent_type: agent, session_id: 's', tool_name: 'Edit', tool_input: { file_path: file } }), encoding: 'utf8' });
    return out ? JSON.parse(out).hookSpecificOutput.additionalContext : '';
  };
  assert.match(read(d, '.team/04-ARCHITECTURE.md'), /\*\*Version:\*\* 0\.1/);
  assert.match(read(d, '.team/CHANGELOG.md'), /\| Date \| Document \| Version \| By \|/);
  assert.doesNotMatch(read(d, '.team/05-TASK-BOARD.md'), /Version:/);
  // lần 1: sửa nội dung nhưng quên tăng version và quên CHANGELOG → bản cũ được lưu + nhắc cả hai
  fire('PreToolUse', 'tech-lead');
  fs.writeFileSync(doc, read(d, '.team/04-ARCHITECTURE.md').replace('## Tech Stack\n(TBD)', '## Tech Stack\nNext.js 15'));
  let msg = fire('PostToolUse', 'tech-lead');
  assert.match(msg, /bump its Version \(still 0\.1/);
  assert.match(msg, /add a row at the top of \.team\/CHANGELOG\.md/);
  const snaps = fs.readdirSync(path.join(d, '.team/history/04-ARCHITECTURE')).filter((f) => f.endsWith('.md'));
  assert.strictEqual(snaps.length, 1);
  assert.match(snaps[0], /^v0\.1__.*__tech-lead\.md$/);
  assert.match(read(d, `.team/history/04-ARCHITECTURE/${snaps[0]}`), /## Tech Stack\n\(TBD\)/);
  // lần 2 (cùng đợt): tăng version + ghi CHANGELOG → không nhắc nữa, không chụp thêm bản trung gian
  fire('PreToolUse', 'tech-lead');
  fs.writeFileSync(doc, read(d, '.team/04-ARCHITECTURE.md').replace('**Version:** 0.1 · **Updated:** - · **By:** -', '**Version:** 1.0 · **Updated:** 2026-12-02 · **By:** tech-lead'));
  fs.writeFileSync(path.join(d, '.team/CHANGELOG.md'), read(d, '.team/CHANGELOG.md').replace('| - | - | 0.1 |', '| 2026-12-02 | 04-ARCHITECTURE | 1.0 | tech-lead | Chốt stack Next.js | ADR-001 |\n| - | - | 0.1 |'));
  msg = fire('PostToolUse', 'tech-lead');
  assert.strictEqual(msg, '');
  assert.strictEqual(fs.readdirSync(path.join(d, '.team/history/04-ARCHITECTURE')).filter((f) => f.endsWith('.md')).length, 1);
  // không đổi nội dung → không ghi gì
  fire('PreToolUse', 'pm');
  assert.strictEqual(fire('PostToolUse', 'pm'), '');
  // sự kiện cho dashboard + log
  const docs = read(d, '.team/activity.jsonl').trim().split('\n').map((l) => JSON.parse(l)).filter((e) => e.type === 'doc');
  assert.deepStrictEqual(docs.map((e) => [e.agent, e.file, e.from, e.to]), [['tech-lead', '04-ARCHITECTURE.md', '0.1', '0.1'], ['tech-lead', '04-ARCHITECTURE.md', '0.1', '1.0']]);
  assert.match(read(d, '.team/activity.log'), /DOC   tech-lead updated 04-ARCHITECTURE\.md 0\.1 → 1\.0/);
  // task board và CHANGELOG không bị version hoá
  const board = path.join(d, '.team/05-TASK-BOARD.md');
  fire('PreToolUse', 'be-lead', board);
  fs.appendFileSync(board, '| BE-01 | be-lead | x | sonnet | a | - | Todo | - |\n');
  assert.strictEqual(fire('PostToolUse', 'be-lead', board), '');
  assert.ok(!fs.existsSync(path.join(d, '.team/history/05-TASK-BOARD')));
  // agent không được sửa lịch sử; .gitignore có history
  const guard = execFileSync(process.execPath, [path.join(d, '.claude/hooks/team-guard.js')], { input: JSON.stringify({ agent_type: 'pm', tool_name: 'Write', tool_input: { file_path: path.join(d, '.team/history/04-ARCHITECTURE/x.md') } }), encoding: 'utf8' });
  assert.strictEqual(JSON.parse(guard).hookSpecificOutput.permissionDecision, 'deny');
  assert.match(read(d, '.gitignore'), /^\.team\/history\/$/m);
});
