const fs = require('fs');
const assert = require('assert');
const { execFileSync } = require('child_process');
const os = require('os');
const path = require('path');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'drawer-answer-'));
try {
  fs.mkdirSync(path.join(base, 'bin'));
  const gui = path.join(base, 'bin/vintask-gui.html');
  fs.copyFileSync('/home/vinta/.claude/council-loop/bin/vintask-gui.html', gui);
  execFileSync('patch', ['-p1', '-i', path.resolve(__dirname, 'drawer-answer.patch')], { cwd: base, stdio: 'pipe' });
  const source = fs.readFileSync(gui, 'utf8');
  const start = source.indexOf('    if(res.ok){\n      loadTasks();', source.indexOf('// intervention actions (Go / Approve / Send / Reopen)'));
  const end = source.indexOf('\n    return;', start);
  assert(start >= 0 && end > start, 'patched answer branch exists');
  const branch = new Function('res', 'ib', 'DRAWER', 'id', 'loadTasks', 'refreshDrawer', source.slice(start, end));
  let loads = 0, refreshes = 0;
  const ib = { disabled: true }, drawer = { openId: 'A' };
  const run = ok => branch({ok}, ib, drawer, 'A', () => loads++, () => refreshes++);
  run(true);
  assert.strictEqual(drawer.openId, 'A');
  assert.deepStrictEqual([loads, refreshes], [1, 1]);
  drawer.openId = 'B'; run(true);
  assert.deepStrictEqual([loads, refreshes, drawer.openId], [2, 1, 'B']);
  run(false);
  assert.strictEqual(ib.disabled, false);
  assert.deepStrictEqual([loads, refreshes], [2, 1]);
  console.log('5/5 checks pass: patch applies; success keeps and refreshes drawer; navigation respected; failure re-enables button without refresh');
} finally { fs.rmSync(base, { recursive: true, force: true }); }
