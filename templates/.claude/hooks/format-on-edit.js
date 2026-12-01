#!/usr/bin/env node
// PostToolUse hook (Edit|Write): format the edited file with the project's OWN formatter.
// It only runs a formatter when the project is already configured for it and the binary is
// installed locally (or on PATH for language toolchains). It never installs anything, never
// fails the tool call, and is skipped for .team/ and .claude/ files.
// Disable with AGENT_FACTORY_NO_FORMAT=1.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

if (process.env.AGENT_FACTORY_NO_FORMAT === '1') process.exit(0);

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let input = {};
  try {
    input = JSON.parse(raw || '{}');
  } catch {
    process.exit(0);
  }
  const file = (input.tool_input && input.tool_input.file_path) || '';
  if (!file || !fs.existsSync(file)) process.exit(0);
  const root = findRoot(path.dirname(file));
  const relParts = path.relative(root, file).split(path.sep);
  if (relParts[0] === '..' || relParts.includes('.team') || relParts.includes('.claude') || relParts.includes('node_modules')) process.exit(0);

  const cmd = pickFormatter(file, root);
  if (!cmd) process.exit(0);
  const r = spawnSync(cmd[0], cmd.slice(1), { cwd: root, encoding: 'utf8', timeout: 20000 });
  if (r.status !== 0 && !r.error) {
    // Report (non-blocking) so the agent knows formatting failed, e.g. due to a syntax error.
    const msg = (r.stderr || r.stdout || '').trim().split('\n').slice(0, 5).join('\n');
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PostToolUse',
          additionalContext: `[format] ${path.basename(cmd[0])} failed on ${path.basename(file)}:\n${msg}`,
        },
      })
    );
  }
  process.exit(0);
});

// Nearest ancestor with a project marker (handles monorepos and worktrees).
function findRoot(dir) {
  const markers = ['package.json', 'composer.json', 'pyproject.toml', 'pubspec.yaml', 'go.mod', 'Cargo.toml', '.git'];
  let d = dir;
  while (true) {
    if (markers.some((m) => fs.existsSync(path.join(d, m)))) return d;
    const up = path.dirname(d);
    if (up === d) return dir;
    d = up;
  }
}

function exists(root, ...names) {
  return names.some((n) => fs.existsSync(path.join(root, n)));
}

function read(root, name) {
  try {
    return fs.readFileSync(path.join(root, name), 'utf8');
  } catch {
    return '';
  }
}

function onPath(bin) {
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [bin], { encoding: 'utf8' });
  return r.status === 0;
}

function localBin(root, name) {
  const p = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? `${name}.cmd` : name);
  return fs.existsSync(p) ? p : null;
}

function pickFormatter(file, root) {
  const ext = path.extname(file).toLowerCase();
  const web = ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.vue', '.svelte', '.css', '.scss', '.html', '.json', '.md', '.yml', '.yaml'];

  if (web.includes(ext)) {
    const biome = localBin(root, 'biome');
    if (biome && exists(root, 'biome.json', 'biome.jsonc')) return [biome, 'format', '--write', file];
    const prettier = localBin(root, 'prettier');
    const hasPrettierConfig =
      exists(root, '.prettierrc', '.prettierrc.json', '.prettierrc.yml', '.prettierrc.yaml', '.prettierrc.js', '.prettierrc.cjs', '.prettierrc.mjs', 'prettier.config.js', 'prettier.config.cjs', 'prettier.config.mjs') ||
      /"prettier"\s*:/.test(read(root, 'package.json'));
    if (prettier && hasPrettierConfig) return [prettier, '--write', '--log-level', 'warn', file];
    return null;
  }
  if (ext === '.py') {
    const pyproject = read(root, 'pyproject.toml');
    if ((exists(root, 'ruff.toml', '.ruff.toml') || /\[tool\.ruff/.test(pyproject)) && onPath('ruff')) return ['ruff', 'format', file];
    if (/\[tool\.black/.test(pyproject) && onPath('black')) return ['black', '-q', file];
    return null;
  }
  if (ext === '.php') {
    const pint = path.join(root, 'vendor', 'bin', 'pint');
    if (fs.existsSync(pint)) return [pint, file];
    return null;
  }
  if (ext === '.dart' && exists(root, 'pubspec.yaml') && onPath('dart')) return ['dart', 'format', file];
  if (ext === '.go' && onPath('gofmt')) return ['gofmt', '-w', file];
  if (ext === '.rs' && exists(root, 'Cargo.toml') && onPath('rustfmt')) return ['rustfmt', '--edition', '2021', file];
  return null;
}
