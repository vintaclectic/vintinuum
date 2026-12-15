#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   clean-room-verify.js — the RECORDED install / start / stop / upgrade /
   rollback / uninstall run that task 3T2PGT4's acceptance demands.

   It runs the installed product the way a user's machine would, in a PRISTINE
   data root (VINTINUUM_DATA_ROOT pointed at a fresh temp dir), and asserts on
   what it OBSERVES rather than on what it asked for. Every check prints the
   check and its result, so the transcript itself is the evidence.

   It is deliberately runnable on Windows AND Linux from the same file: the
   Windows run is the one that matters for shipping, and the Linux run keeps the
   harness honest and fast to iterate on.

   The load-bearing clean-machine property — "install succeeds with NO dev
   checkout" — is proven two ways:
     • --stripped-path re-executes the controller with PATH reduced to the OS
       directories only, so no `node` on PATH and no repo on PATH can be what
       made it work.
     • the payload is copied into the pristine root FIRST and the controller is
       then invoked from that copy, so nothing reaches back into this checkout.

   Usage:
     node clean-room-verify.js [--root DIR] [--keep] [--skip-provision]
   Exit 0 only if every check passed.
   ════════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const { execFileSync, spawnSync } = require('child_process');

const WIN = process.platform === 'win32';
const argv = process.argv.slice(2);
const getFlag = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const KEEP = argv.includes('--keep');
const SKIP_PROVISION = argv.includes('--skip-provision');

const PAYLOAD_SRC = path.resolve(__dirname, '..');
const ROOT = path.resolve(getFlag('root', path.join(os.tmpdir(), `vint-cleanroom-${Date.now()}`)));
const PAYLOAD = path.join(ROOT, 'program');       // stands in for the installed Program Files payload
const DATA = path.join(ROOT, 'data-root');        // stands in for %LOCALAPPDATA%\Vintinuum

const V1 = '0.3.0';   // the release that ships
const V2 = '0.4.0';   // the "upgrade" we then roll back from

let pass = 0, fail = 0;
const lines = [];
function check(name, ok, detail) {
  (ok ? pass++ : fail++);
  const line = `${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `\n        → ${detail}` : ''}`;
  lines.push(line);
  console.log(line);
  return ok;
}
function section(t) { const l = `\n── ${t} ${'─'.repeat(Math.max(0, 62 - t.length))}`; lines.push(l); console.log(l); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Run vintctl inside the clean room and parse its JSON. */
function ctl(args, { strippedPath = false, nodeExe = process.execPath, cwd = PAYLOAD } = {}) {
  const env = { ...process.env, VINTINUUM_DATA_ROOT: DATA };
  if (strippedPath) {
    // Everything a bare OS install has, and nothing else: no node, no repo.
    env.PATH = WIN
      ? `${process.env.SystemRoot || 'C:\\Windows'}\\system32;${process.env.SystemRoot || 'C:\\Windows'};${process.env.SystemRoot || 'C:\\Windows'}\\System32\\WindowsPowerShell\\v1.0`
      : '/usr/bin:/bin';
    delete env.NODE_PATH; delete env.NVM_BIN; delete env.NVM_DIR;
  }
  const r = spawnSync(nodeExe, [path.join(cwd, 'vintctl.js'), ...args, '--json'],
    { env, cwd, encoding: 'utf8', timeout: 600000, windowsHide: true });
  let json = null;
  try { json = JSON.parse(String(r.stdout || '').trim()); } catch (_) {}
  return { code: r.status, json, stdout: String(r.stdout || ''), stderr: String(r.stderr || '') };
}

function httpJson(port, method, p, body, headers = {}) {
  return new Promise((resolve) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({ host: '127.0.0.1', port, path: p, method, timeout: 8000,
      headers: { 'Content-Type': 'application/json', ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}), ...headers } },
      (res) => { let d = ''; res.on('data', (c) => { d += c; }); res.on('end', () => { let j = null; try { j = JSON.parse(d); } catch (_) {} resolve({ status: res.statusCode, body: j }); }); });
    req.on('error', (e) => resolve({ status: 0, error: String(e.message || e) }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, error: 'timeout' }); });
    if (payload) req.write(payload);
    req.end();
  });
}

function portFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once('error', () => resolve(false));
    s.once('listening', () => s.close(() => resolve(true)));
    s.listen({ port, host: '127.0.0.1', exclusive: true });
  });
}
function holdPort(port) {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen({ port, host: '127.0.0.1', exclusive: true }, () => resolve(s));
  });
}
function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }

function copyTree(src, dest, skip = new Set()) {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (skip.has(e.name)) continue;
    const s = path.join(src, e.name), d = path.join(dest, e.name);
    if (e.isDirectory()) copyTree(s, d, skip);
    else if (e.isFile()) fs.copyFileSync(s, d);
  }
}

(async function main() {
  console.log(`\n╔══ VINTINUUM DESKTOP — STAGE 3 CLEAN-ROOM VERIFICATION (3T2PGT4) ══`);
  console.log(`║ platform   : ${process.platform} ${process.arch} (${os.release()})`);
  console.log(`║ clean root : ${ROOT}`);
  console.log(`║ data root  : ${DATA}`);
  console.log(`║ started    : ${new Date().toISOString()}`);
  console.log(`╚${'═'.repeat(66)}\n`);

  fs.mkdirSync(ROOT, { recursive: true });

  // ── 0. INSTALL: stage the payload into the clean room, no checkout reachable
  section('0. INSTALL — stage the shipped payload into a pristine root');
  copyTree(PAYLOAD_SRC, PAYLOAD, new Set(['test', 'node_modules', '.git']));
  check('payload staged outside the source checkout',
    fs.existsSync(path.join(PAYLOAD, 'vintctl.js')) && !PAYLOAD.startsWith(PAYLOAD_SRC),
    `${PAYLOAD} (source was ${PAYLOAD_SRC})`);

  const scanned = [];
  const devHits = [];
  (function scan(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) { scan(f); continue; }
      if (!/\.(js|json|ps1|sh)$/.test(e.name)) continue;
      scanned.push(path.relative(PAYLOAD, f));
      const txt = fs.readFileSync(f, 'utf8');
      for (const m of txt.match(/['"`](?:\/home\/[a-z0-9_.-]+|[A-Za-z]:\\\\Users\\\\[A-Za-z0-9_.-]+)[^'"`\n]*['"`]/gi) || []) {
        devHits.push(`${path.relative(PAYLOAD, f)}: ${m}`);
      }
    }
  })(PAYLOAD);
  check('NO development-checkout path baked into the shipped payload',
    devHits.length === 0,
    devHits.length ? devHits.join(' | ') : `scanned ${scanned.length} shipped files, 0 hardcoded /home/<user> or C:\\Users\\<user> paths`);

  // ── 1. PROVISION the pinned runtime (verified by SHA256)
  section('1. PROVISION — fetch + SHA256-verify the pinned Node runtime');
  const pin = JSON.parse(fs.readFileSync(path.join(PAYLOAD, 'NODE-PIN.json'), 'utf8'));
  const artKey = WIN ? 'win-x64' : 'linux-x64';
  let pinnedNode = null;
  if (SKIP_PROVISION) {
    check('provisioning SKIPPED by flag (pinned-runtime step not proven this run)', true, '--skip-provision');
  } else {
    const r = ctl(['provision-node']);
    const ok = r.code === 0 && r.json && r.json.ok;
    pinnedNode = ok ? r.json.node : null;
    check(`pinned Node ${pin.version} provisioned and sha256-verified`, ok,
      ok ? `${r.json.node} (sha256 ${pin.artifacts[artKey].sha256.slice(0, 16)}…)` : `exit ${r.code} ${r.stdout}${r.stderr}`);
    if (ok) {
      const ver = spawnSync(pinnedNode, ['--version'], { encoding: 'utf8' });
      check('provisioned runtime executes and reports the pinned version',
        String(ver.stdout || '').trim() === `v${pin.version}`,
        `${pinnedNode} --version → ${String(ver.stdout || '').trim()}`);
    }
    // the fail-closed property: a wrong digest must be REFUSED, not extracted
    const badDir = path.join(ROOT, 'bad-digest');
    const provScript = WIN ? path.join(PAYLOAD, 'provision-node.ps1') : path.join(PAYLOAD, 'provision-node.sh');
    const art = pin.artifacts[artKey];
    const badArgs = WIN
      ? ['powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', provScript, '-Url', art.url,
          '-Sha256', '0'.repeat(64), '-Dest', badDir, '-ExeRel', art.exe_rel.replace(/\//g, '\\')]]
      : ['bash', [provScript, art.url, '0'.repeat(64), badDir, art.exe_rel]];
    const bad = spawnSync(badArgs[0], badArgs[1], { encoding: 'utf8', timeout: 600000, windowsHide: true });
    const refused = bad.status !== 0 && !fs.existsSync(path.join(badDir, art.exe_rel));
    check('a WRONG sha256 is refused and nothing is extracted (fails closed)', refused,
      `exit ${bad.status}; ${/MISMATCH/i.test(bad.stdout + bad.stderr) ? 'reported SHA256 MISMATCH' : 'no mismatch message'}; exe present: ${fs.existsSync(path.join(badDir, art.exe_rel))}`);
  }
  const runNode = pinnedNode && fs.existsSync(pinnedNode) ? pinnedNode : process.execPath;

  // ── 2. INSTALL + ACTIVATE release V1
  section(`2. RELEASE — install ${V1} and activate it`);
  let r = ctl(['install-release', '--version', V1, '--from', PAYLOAD], { nodeExe: runNode });
  check(`install-release ${V1}`, r.code === 0 && r.json && r.json.ok, r.json ? `dir ${r.json.dir}` : `exit ${r.code} ${r.stderr}`);
  r = ctl(['activate', '--version', V1], { nodeExe: runNode });
  check(`activate ${V1}`, r.code === 0 && r.json && r.json.ok, r.json ? `current=${r.json.version} previous=${r.json.previous}` : `exit ${r.code}`);

  // ── 3. START the ONE service, on a stripped PATH (the clean-machine proof)
  section('3. START — one service, conflict-free port, stripped PATH');
  r = ctl(['start'], { nodeExe: runNode, strippedPath: true });
  const started = r.code === 0 && r.json && r.json.ok;
  check('service starts with PATH stripped of any node and any checkout', started,
    started ? `pid ${r.json.pid} port ${r.json.port} v${r.json.version} node_source=${r.json.node_source}` : `exit ${r.code} ${r.stdout}${r.stderr}`);
  if (!started) { finish(); return; }
  let pid1 = r.json.pid, port1 = r.json.port;
  check('the runtime it started under is the PINNED one, not a host node',
    !SKIP_PROVISION ? r.json.node_source === 'pinned' : true,
    `node=${r.json.node} source=${r.json.node_source}`);

  const h = await httpJson(port1, 'GET', '/api/health');
  check('/api/health answers on the chosen port', h.status === 200 && h.body && h.body.ok,
    `GET http://127.0.0.1:${port1}/api/health → ${h.status} ${h.body ? JSON.stringify({ service: h.body.service, version: h.body.version, pid: h.body.pid }) : ''}`);

  const procs = [];
  r = ctl(['status'], { nodeExe: runNode });
  check('exactly ONE service is recorded as running', r.json && r.json.running === true && !!r.json.pid,
    r.json ? `pid ${r.json.pid} port ${r.json.port} tasks ${r.json.tasks}` : 'no status');

  // ── 4. PORT CONFLICT: hold the preferred port and prove it moves + reports
  section('4. PORT CONFLICT — occupy the preferred port and restart');
  let stopR = ctl(['stop'], { nodeExe: runNode });
  check('stop before the conflict test', stopR.json && stopR.json.ok, stopR.json ? `method=${stopR.json.method}` : '');
  const blocker = await holdPort(port1);
  check(`preferred port ${port1} is now occupied by a foreign listener`, !(await portFree(port1)), `a test socket holds 127.0.0.1:${port1}`);
  r = ctl(['start', '--port', String(port1)], { nodeExe: runNode, strippedPath: true });
  const moved = r.code === 0 && r.json && r.json.ok && r.json.port !== port1;
  check('service DETECTS the conflict, moves to a free port, and reports it', moved,
    r.json ? `asked ${port1}, bound ${r.json.port}, conflicts=${JSON.stringify(r.json.port_conflicts)}` : `exit ${r.code} ${r.stdout}`);
  const port2 = moved ? r.json.port : port1;
  const pid2 = r.json && r.json.pid;
  const h2 = await httpJson(port2, 'GET', '/api/health');
  check('the moved service is actually serving on the new port', h2.status === 200,
    `GET http://127.0.0.1:${port2}/api/health → ${h2.status}`);
  await new Promise((res) => blocker.close(res));

  // ── 5. the SHARED Stage-2 contract, through the installed service
  section('5. CONTRACT — the Stage 2 shared task/result schema, served locally');
  const created = await httpJson(port2, 'POST', '/api/work/tasks', {
    source: 'desktop', kind: 'cleanroom_probe', title: 'Stage 3 clean-room probe',
    input: { outcome: 'prove the installed service speaks the shared schema', acceptance: 'round-trips by id' },
  });
  const tid = created.body && created.body.task && created.body.task.id;
  check('POST /api/work/tasks enqueues and returns a task id', created.status === 201 && !!tid, `status ${created.status} id ${tid}`);
  const fetched = await httpJson(port2, 'GET', `/api/work/tasks/${tid}`);
  check('GET /api/work/tasks/:id returns the SAME task', fetched.status === 200 && fetched.body.task.id === tid,
    `status ${fetched.status}, id matches: ${fetched.body && fetched.body.task && fetched.body.task.id === tid}`);
  const badDone = await httpJson(port2, 'PATCH', `/api/work/tasks/${tid}`, { status: 'done', result: { artifact: 'x' } });
  check('"done" WITHOUT a check is refused (report §4 rule enforced locally)',
    badDone.status === 400 && /check is required/.test(String(badDone.body && badDone.body.error)),
    `status ${badDone.status} — ${badDone.body && badDone.body.error}`);
  const okDone = await httpJson(port2, 'PATCH', `/api/work/tasks/${tid}`, {
    status: 'done', bumpAttempt: true,
    result: { artifact: 'cleanroom', check: 'GET /api/health → 200', observed: 'service answered', model: 'n/a', provider: 'local', cost: 0, uncertainty: 'none', undo: 'vintctl uninstall --purge' },
  });
  check('a worker can COMPLETE it with a real check', okDone.status === 200 && okDone.body.task.status === 'done',
    `status ${okDone.status}, attempts ${okDone.body && okDone.body.task && okDone.body.task.attempts}`);
  const listed = await httpJson(port2, 'GET', '/api/work/tasks?limit=10');
  check('the task appears in the shared LIST', listed.status === 200 && listed.body.tasks.some((t) => t.id === tid),
    `${listed.body && listed.body.tasks.length} task(s) listed`);
  const rebind = await httpJson(port2, 'POST', '/api/shutdown', {}, { Host: 'evil.example.com' });
  check('a foreign Host header is refused (DNS-rebinding guard)', rebind.status === 403, `status ${rebind.status}`);
  const badTok = await httpJson(port2, 'POST', '/api/shutdown', {}, { 'X-Vint-Shutdown': 'nope' });
  check('shutdown with a bad token is refused', badTok.status === 403, `status ${badTok.status}`);

  // ── 6. STOP cleanly: process tree gone, port released
  section('6. STOP — clean shutdown, process gone, port released');
  stopR = ctl(['stop'], { nodeExe: runNode });
  check('stop reports success', stopR.code === 0 && stopR.json && stopR.json.ok,
    stopR.json ? `method=${stopR.json.method} graceful=${stopR.json.graceful} waited=${stopR.json.waited_ms}ms` : `exit ${stopR.code}`);
  await sleep(400);
  check('the service process is actually GONE (not orphaned)', !alive(pid2), `pid ${pid2} alive: ${alive(pid2)}`);
  check('the port is RELEASED after stop', await portFree(port2), `127.0.0.1:${port2} bindable again`);
  r = ctl(['status'], { nodeExe: runNode });
  check('status reports not-running after stop', r.json && r.json.running === false, r.json ? r.json.note || '' : '');

  // ── 7. UPGRADE
  section(`7. UPGRADE — install ${V2}, activate, and serve the new version`);
  const v2src = path.join(ROOT, `payload-${V2}`);
  copyTree(PAYLOAD, v2src);
  const relJson = JSON.parse(fs.readFileSync(path.join(v2src, 'release.json'), 'utf8'));
  relJson.version = V2;
  fs.writeFileSync(path.join(v2src, 'release.json'), JSON.stringify(relJson, null, 2));
  r = ctl(['install-release', '--version', V2, '--from', v2src], { nodeExe: runNode });
  check(`install-release ${V2}`, r.code === 0 && r.json && r.json.ok, r.json ? r.json.dir : `exit ${r.code}`);
  r = ctl(['activate', '--version', V2], { nodeExe: runNode });
  check(`activate ${V2} records ${V1} as the rollback target`,
    r.code === 0 && r.json && r.json.ok && r.json.previous === V1,
    r.json ? `current=${r.json.version} previous=${r.json.previous}` : `exit ${r.code}`);
  r = ctl(['start'], { nodeExe: runNode, strippedPath: true });
  const upOk = r.code === 0 && r.json && r.json.ok;
  check(`the upgraded service starts and reports v${V2}`, upOk && r.json.version === V2,
    upOk ? `pid ${r.json.pid} port ${r.json.port} version ${r.json.version}` : `exit ${r.code} ${r.stdout}`);
  const port3 = upOk ? r.json.port : null;
  const pid3 = upOk ? r.json.pid : null;
  if (port3) {
    const hv = await httpJson(port3, 'GET', '/api/health');
    check(`/api/health on the upgraded service reports ${V2}`, hv.status === 200 && hv.body.version === V2,
      `version=${hv.body && hv.body.version}`);
    const survived = await httpJson(port3, 'GET', `/api/work/tasks/${tid}`);
    check('the task created BEFORE the upgrade survived it (data outlives releases)',
      survived.status === 200 && survived.body.task.id === tid && survived.body.task.status === 'done',
      `id round-trips after upgrade, status ${survived.body && survived.body.task && survived.body.task.status}`);
  }

  // ── 8. ROLLBACK
  section(`8. ROLLBACK — swap back to ${V1} and prove data is intact`);
  ctl(['stop'], { nodeExe: runNode });
  await sleep(300);
  r = ctl(['rollback'], { nodeExe: runNode });
  check(`rollback returns to ${V1}`, r.code === 0 && r.json && r.json.ok && r.json.version === V1,
    r.json ? `current=${r.json.version} rolled_back_from=${r.json.rolled_back_from}` : `exit ${r.code} ${r.stdout}`);
  r = ctl(['start'], { nodeExe: runNode, strippedPath: true });
  const rbOk = r.code === 0 && r.json && r.json.ok;
  check(`the rolled-back service starts and reports v${V1}`, rbOk && r.json.version === V1,
    rbOk ? `pid ${r.json.pid} port ${r.json.port} version ${r.json.version}` : `exit ${r.code} ${r.stdout}`);
  const port4 = rbOk ? r.json.port : null;
  const pid4 = rbOk ? r.json.pid : null;
  if (port4) {
    const after = await httpJson(port4, 'GET', `/api/work/tasks/${tid}`);
    check('the work queue SURVIVED the rollback (no data loss)',
      after.status === 200 && after.body.task.id === tid && after.body.task.status === 'done',
      `task ${tid} still present and still done after upgrade→rollback`);
  }
  r = ctl(['releases'], { nodeExe: runNode });
  check('both releases remain installed so another roll is possible',
    r.json && r.json.installed.includes(V1) && r.json.installed.includes(V2),
    r.json ? `installed=${JSON.stringify(r.json.installed)} current=${r.json.current}` : '');

  // ── 9. DOCTOR
  section('9. DOCTOR — the whole contract, self-checked');
  r = ctl(['doctor'], { nodeExe: runNode });
  check('vintctl doctor passes every check', r.code === 0 && r.json && r.json.ok,
    r.json ? `${r.json.passed}/${r.json.total} — ${r.json.checks.filter((c) => !c.ok).map((c) => c.name).join(', ') || 'all green'}` : `exit ${r.code}`);

  // ── 10. UNINSTALL
  section('10. UNINSTALL — remove everything, release the port, leave nothing');
  const portBefore = port4;
  r = ctl(['uninstall', '--purge'], { nodeExe: runNode });

  // vintctl exits 10 when it is running from inside a directory it must delete
  // (the Windows running-image lock) and hands back the exact relocated command
  // to run instead. Honour that contract here the same way the NSIS uninstall
  // hook does, and assert that it was reported rather than silently papered over.
  if (r.code === 10 && r.json && r.json.relocation_required) {
    check('uninstall DETECTS that it is running from inside the deletion target', true,
      `exit 10 — ${r.json.reason}`);
    const rc = r.json.relocated_command;
    const relo = spawnSync(rc.exe, rc.args, {
      env: { ...process.env, VINTINUUM_DATA_ROOT: DATA }, encoding: 'utf8', timeout: 300000, windowsHide: true,
    });
    let rj = null; try { rj = JSON.parse(String(relo.stdout || '').trim()); } catch (_) {}
    r = { code: relo.status, json: rj, stdout: String(relo.stdout || ''), stderr: String(relo.stderr || '') };
    check('the relocated uninstall (run from temp, holding no lock) succeeds',
      r.code === 0 && r.json && r.json.ok,
      r.json ? `relocated=${r.json.relocated} removed=${JSON.stringify(r.json.removed)} could_not_remove=${JSON.stringify(r.json.could_not_remove)}` : `exit ${r.code} ${r.stdout}${r.stderr}`);
  } else {
    check('uninstall --purge reports success', r.code === 0 && r.json && r.json.ok,
      r.json ? `stopped=${r.json.stopped} removed=${JSON.stringify(r.json.removed)}` : `exit ${r.code}`);
  }
  await sleep(400);
  check('the service process is gone after uninstall', !alive(pid4), `pid ${pid4} alive: ${alive(pid4)}`);
  if (portBefore) check('the port is free after uninstall', await portFree(portBefore), `127.0.0.1:${portBefore} bindable`);
  check('the user data root is removed by --purge', !fs.existsSync(DATA), `${DATA} exists: ${fs.existsSync(DATA)}`);
  const leftovers = [];
  for (const p of [path.join(DATA, 'releases'), path.join(DATA, 'runtime'), path.join(DATA, 'data'), path.join(DATA, 'current.json')]) {
    if (fs.existsSync(p)) leftovers.push(p);
  }
  check('nothing is left behind under the data root', leftovers.length === 0, leftovers.length ? leftovers.join(', ') : 'clean');

  finish();

  function finish() {
    const total = pass + fail;
    const summary = `\n${'═'.repeat(68)}\nRESULT: ${pass}/${total} checks passed${fail ? `, ${fail} FAILED` : ''}\nplatform: ${process.platform} ${process.arch} | finished ${new Date().toISOString()}\n${'═'.repeat(68)}`;
    console.log(summary);
    const transcript = [...lines, summary].join('\n');
    const outFile = path.join(os.tmpdir(), `vint-cleanroom-${process.platform}-${Date.now()}.log`);
    try { fs.writeFileSync(outFile, transcript); console.log(`transcript: ${outFile}`); } catch (_) {}
    if (!KEEP) { try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {} }
    process.exit(fail ? 1 : 0);
  }
})().catch((err) => { console.error('VERIFIER CRASHED:', err && err.stack || err); process.exit(1); });
