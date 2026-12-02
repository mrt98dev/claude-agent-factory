#!/usr/bin/env node
// Notification hook (opt-in via the `--notify` install flag): show a desktop notification when Claude
// is waiting for the User (permission prompt or idle input). macOS: osascript, Linux: notify-send,
// otherwise a terminal bell. Never blocks.
const { spawnSync } = require('child_process');

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let input = {};
  try {
    input = JSON.parse(raw || '{}');
  } catch {}
  const title = 'Claude Agent Factory';
  const message = String(input.message || 'PM is waiting for your input').slice(0, 200);
  if (process.env.AGENT_FACTORY_NOTIFY_DRY_RUN === '1') {
    process.stdout.write(`${title}: ${message}\n`);
    process.exit(0);
  }
  try {
    if (process.platform === 'darwin') {
      const esc = (s) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      spawnSync('osascript', ['-e', `display notification "${esc(message)}" with title "${esc(title)}"`], { timeout: 5000 });
    } else if (process.platform === 'linux') {
      spawnSync('notify-send', [title, message], { timeout: 5000 });
    } else {
      process.stderr.write('\x07');
    }
  } catch {}
  process.exit(0);
});
