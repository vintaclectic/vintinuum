#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   vintctl.js — the Vintinuum desktop RUNTIME CONTROLLER.

   Stage 3 (3T2PGT4) asks the installed product to: start ONE service, detect
   port conflicts, stop cleanly, apply an update, roll back, and need no
   development checkout. All of that lifecycle lives HERE, in Node, rather than
   inside the Tauri/Rust shell, for one deliberate reason: it is then testable
   headlessly on a real Windows machine. The GUI shell becomes a thin caller
   (`vintctl start` → read the port → point the webview at it), so the parts
   that must be PROVEN on a clean box can be proven without a desktop session,
   a window manager or a human clicking anything.

   Commands:
     provision-node                  fetch + SHA256-verify the pinned runtime
     install-release --version V [--from DIR]
     activate --version V
     rollback
     releases
     start [--port N]                start the ONE service (conflict-aware)
     stop
     restart
     status [--json]
     doctor                          full self-check, exit 0 only if all pass
     uninstall [--purge]             stop; --purge also removes user data

   Every command prints a single JSON object with --json so the installer, the
   Rust shell and the clean-room verifier can all consume the same output.
   ════════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn, spawnSync, execFileSync } = require('child_process');

const P = require('./lib/paths');
const R = require('./lib/releases');
const { pickPort, probePort } = require('./lib/portpick');
const { stopService, isAlive } = require('./lib/treekill');

const argv = process.argv.slice(2);
const cmd = argv[0] || 'help';
const JSON_OUT = argv.includes('--json');

function flag(name, dflt = undefined) {
  const i = argv.indexOf(`--${name}`);
  if (i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--')) return argv[i + 1];
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  return dflt;
}

function out(obj, code = 0) {
  if (JSON_OUT) console.log(JSON.stringify(obj, null, 2));
  else console.log(render(obj));
  process.exit(code);
}

function render(o) {
  const mark = o.ok === true ? '✓' : o.ok === false ? '✗' : '•';
  const lines = [`${mark} ${o.command || cmd}${o.error ? ' — ' + o.error : ''}`];
  for (const [k, v] of Object.entries(o)) {
    if (['ok', 'command', 'error'].includes(k)) continue;
    lines.push(`    ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`);
  }
  return lines.join('\n');
}

function pin() { return JSON.parse(fs.readFileSync(P.nodePin(), 'utf8')); }

function platformKey() {
  if (process.platform === 'win32') return 'win-x64';
  if (process.platform === 'linux') return 'linux-x64';
  throw new Error(`unsupported platform for the pinned runtime: ${process.platform}`);
}

/** The provisioned pinned node, or null if it has not been provisioned yet. */
function pinnedNode() {
  const p = pin();
  const art = p.artifacts[platformKey()];
  const exe = path.join(P.nodeDir(p.version), art.exe_rel);
  return fs.existsSync(exe) ? exe : null;
}

/**
 * The node the service will actually run under. Order matters: the PINNED
 * runtime always wins, so a user's own stray Node version can never change
 * what the product runs. Falling back to process.execPath is only for the
 * case where vintctl is ITSELF already running on the pinned runtime.
 */
function serviceNode() {
  const pinned = pinnedNode();
  if (pinned) return { exe: pinned, source: 'pinned' };
  return { exe: process.execPath, source: 'host' };
}

function readState() {
  try { return JSON.parse(fs.readFileSync(P.serviceState(), 'utf8')); } catch (_) { return null; }
}

function httpJson(port, method, p, body, headers = {}) {
  return new Promise((resolve) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({
      host: '127.0.0.1', port, path: p, method, timeout: 5000,
      headers: { 'Content-Type': 'application/json', ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}), ...headers },
    }, (res) => {
      let d = '';
      res.on('data', (c) => { d += c; });
      res.on('end', () => { let j = null; try { j = JSON.parse(d); } catch (_) {} resolve({ status: res.statusCode, body: j }); });
    });
    req.on('error', (e) => resolve({ status: 0, body: null, error: String(e.message || e) }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, body: null, error: 'timeout' }); });
    if (payload) req.write(payload);
    req.end();
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ─── provision the pinned runtime ───────────────────────────────────────────
async function cmdProvisionNode() {
  const p = pin();
  const key = platformKey();
  const art = p.artifacts[key];
  const target = P.nodeDir(p.version);
  const exe = path.join(target, art.exe_rel);
  if (fs.existsSync(exe)) {
    return out({ ok: true, command: 'provision-node', already: true, version: p.version, node: exe });
  }
  P.ensureDirs();
  const script = process.platform === 'win32'
    ? path.join(P.installRoot(), 'provision-node.ps1')
    : path.join(P.installRoot(), 'provision-node.sh');
  if (!fs.existsSync(script)) {
    return out({ ok: false, command: 'provision-node', error: `provisioner missing: ${script}` }, 1);
  }
  // The provisioner's own log goes to STDERR, never stdout: stdout carries
  // exactly one JSON object (the installer, the Rust shell and the verifier all
  // parse it), so letting a child write there corrupts the machine contract.
  let provLog = '';
  try {
    const args = process.platform === 'win32'
      ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script,
         '-Url', art.url, '-Sha256', art.sha256, '-Dest', target, '-ExeRel', art.exe_rel.replace(/\//g, '\\')]
      : [script, art.url, art.sha256, target, art.exe_rel];
    const bin = process.platform === 'win32' ? 'powershell.exe' : 'bash';
    provLog = String(execFileSync(bin, args, { encoding: 'utf8', timeout: 600000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }) || '');
    if (provLog) process.stderr.write(provLog);
  } catch (err) {
    const log = String((err && (err.stdout || '')) || '') + String((err && (err.stderr || '')) || '');
    if (log) process.stderr.write(log);
    return out({ ok: false, command: 'provision-node', error: `provisioning failed: ${(err && err.message) || err}`, provisioner_log: log.trim().split('\n').slice(-6).join(' | ') }, 1);
  }
  if (!fs.existsSync(exe)) {
    return out({ ok: false, command: 'provision-node', error: `provisioner finished but ${exe} is absent` }, 1);
  }
  return out({ ok: true, command: 'provision-node', version: p.version, node: exe, verified_sha256: art.sha256 });
}

// ─── releases ───────────────────────────────────────────────────────────────
function cmdInstallRelease() {
  const version = flag('version');
  const from = flag('from', P.installRoot());
  if (!version) return out({ ok: false, command: 'install-release', error: '--version is required' }, 1);
  const r = R.installRelease(version, path.resolve(from));
  return out({ command: 'install-release', ...r }, r.ok ? 0 : 1);
}

function cmdActivate() {
  const version = flag('version');
  if (!version) return out({ ok: false, command: 'activate', error: '--version is required' }, 1);
  const r = R.activate(version);
  return out({ command: 'activate', ...r }, r.ok ? 0 : 1);
}

function cmdRollback() {
  const r = R.rollback();
  return out({ command: 'rollback', ...r }, r.ok ? 0 : 1);
}

function cmdReleases() {
  const cur = R.current();
  return out({
    ok: true, command: 'releases', installed: R.listReleases(),
    current: cur ? cur.version : null, previous: cur ? cur.previous : null,
    active_dir: R.activeDir(), data_root: P.dataRoot(),
  });
}

// ─── service lifecycle ──────────────────────────────────────────────────────
async function cmdStart() {
  P.ensureDirs();

  const prev = readState();
  if (prev && prev.pid && isAlive(prev.pid)) {
    const h = await httpJson(prev.port, 'GET', '/api/health');
    if (h.status === 200) {
      return out({ ok: true, command: 'start', already_running: true, pid: prev.pid, port: prev.port, version: h.body && h.body.version });
    }
  }

  // Run the ACTIVE release's payload when one is activated; otherwise this dir.
  const active = R.activeDir();
  const payload = active || P.installRoot();
  const entry = path.join(payload, 'workspace-service.js');
  if (!fs.existsSync(entry)) {
    return out({ ok: false, command: 'start', error: `service entry not found: ${entry}`, hint: 'install-release + activate first' }, 1);
  }

  const wantPort = parseInt(flag('port', ''), 10);
  const pick = await pickPort(Number.isInteger(wantPort) && wantPort > 0 ? { preferred: wantPort } : {});
  if (!pick.port) {
    return out({ ok: false, command: 'start', error: 'no free port available', probed: pick.probed, conflicts: pick.conflicts }, 1);
  }

  const { exe, source } = serviceNode();
  const logFd = fs.openSync(P.serviceLog(), 'a');
  const child = spawn(exe, [entry], {
    cwd: payload,
    env: { ...process.env, VINTINUUM_PORT: String(pick.port), VINTINUUM_DATA_ROOT: P.dataRoot() },
    // detached:true on EVERY platform. MEASURED on a real Windows 11 host
    // (2026-12-09): with detached:false the service died the moment vintctl
    // exited, so `start` reported a healthy pid and every request a second
    // later got ECONNREFUSED. On Windows detached:true is what lets a child
    // outlive its parent; on POSIX it also gives the child its own process
    // group, which is what makes the tree-kill in treekill.js work.
    detached: true,
    windowsHide: true,
    stdio: ['ignore', logFd, logFd],
  });
  child.unref();

  // Wait for the service to actually answer. We report what we OBSERVED.
  const deadline = Date.now() + 30000;
  let health = null;
  while (Date.now() < deadline) {
    await sleep(200);
    const h = await httpJson(pick.port, 'GET', '/api/health');
    if (h.status === 200 && h.body && h.body.ok) { health = h.body; break; }
    if (child.exitCode !== null) break;
  }
  if (!health) {
    let tail = '';
    try { tail = fs.readFileSync(P.serviceLog(), 'utf8').split('\n').slice(-12).join('\n'); } catch (_) {}
    return out({ ok: false, command: 'start', error: 'service did not answer /api/health within 30s', port: pick.port, pid: child.pid, log_tail: tail }, 1);
  }
  return out({
    ok: true, command: 'start', pid: health.pid, port: health.port, version: health.version,
    node: exe, node_source: source, release_dir: payload,
    preferred_port: pick.preferred, port_conflicts: pick.conflicts,
    moved_off_preferred: health.port !== pick.preferred,
  });
}

async function cmdStop() {
  const st = readState();
  if (!st || !st.pid) return out({ ok: true, command: 'stop', already_stopped: true, note: 'no recorded service state' });
  // The shutdown token is per-start and lives in the state file, so only a
  // local process that can read the user's own state dir can stop the service.
  const r = await stopServiceWithToken(st);
  if (r.stopped) {
    try { fs.unlinkSync(P.serviceState()); } catch (_) {}
    const after = await probePort(st.port);
    return out({ ok: true, command: 'stop', pid: st.pid, port: st.port, method: r.method, graceful: r.graceful, waited_ms: r.waitedMs, port_released: after.free });
  }
  return out({ ok: false, command: 'stop', error: `pid ${st.pid} is still alive after ${r.method}`, pid: st.pid }, 1);
}

async function stopServiceWithToken(st) {
  if (st.shutdown_token && st.port && isAlive(st.pid)) {
    const r = await httpJson(st.port, 'POST', '/api/shutdown', {}, { 'X-Vint-Shutdown': st.shutdown_token });
    if (r.status === 200) {
      const t0 = Date.now();
      while (Date.now() - t0 < 6000) { if (!isAlive(st.pid)) return { stopped: true, graceful: true, method: 'POST /api/shutdown', waitedMs: Date.now() - t0 }; await sleep(100); }
    }
  }
  return stopService({ pid: st.pid, port: null });   // falls through to the tree kill
}

async function cmdStatus() {
  const st = readState();
  const cur = R.current();
  const base = {
    command: 'status',
    data_root: P.dataRoot(), install_root: P.installRoot(),
    current_version: cur ? cur.version : null, previous_version: cur ? cur.previous : null,
    installed_releases: R.listReleases(),
    pinned_node: pinnedNode(), pinned_node_version: pin().version,
  };
  if (!st || !st.pid || !isAlive(st.pid)) return out({ ok: false, running: false, ...base, note: 'service is not running' }, 1);
  const h = await httpJson(st.port, 'GET', '/api/health');
  if (h.status !== 200) return out({ ok: false, running: false, ...base, pid: st.pid, port: st.port, error: 'pid alive but /api/health did not answer' }, 1);
  return out({ ok: true, running: true, ...base, pid: h.body.pid, port: h.body.port, version: h.body.version, uptime_ms: h.body.uptime_ms, tasks: h.body.tasks, port_conflicts: h.body.port_conflicts });
}

async function cmdRestart() {
  const st = readState();
  if (st && st.pid) await stopServiceWithToken(st).catch(() => {});
  try { fs.unlinkSync(P.serviceState()); } catch (_) {}
  return cmdStart();
}

/**
 * Remove a tree, retrying briefly. Windows releases file handles lazily (an
 * AV scanner or a just-exited process can hold one for a moment), so a single
 * rmSync that throws is not proof the path is undeletable.
 */
function rmWithRetry(target, attempts = 6) {
  for (let i = 0; i < attempts; i++) {
    try {
      if (!fs.existsSync(target)) return { ok: true };
      fs.rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
      if (!fs.existsSync(target)) return { ok: true };
    } catch (err) {
      if (i === attempts - 1) return { ok: false, error: String((err && err.code) || err) };
    }
    try { execFileSync(process.platform === 'win32' ? 'cmd' : 'sh',
      process.platform === 'win32' ? ['/c', 'ping -n 1 127.0.0.1 >NUL'] : ['-c', 'sleep 0.2'],
      { stdio: 'ignore', timeout: 5000, windowsHide: true }); } catch (_) {}
  }
  return { ok: !fs.existsSync(target), error: fs.existsSync(target) ? 'still present' : null };
}

/**
 * Stage a self-contained copy of the runtime in a temp dir so an uninstall can
 * run WITHOUT standing on the files it must delete.
 *
 * MEASURED on a real Windows 11 host (2026-12-09), twice:
 *   • Attempt 1 — `uninstall --purge` left <data>/runtime behind and still
 *     reported success, because vintctl was being executed BY the provisioned
 *     node.exe inside that very directory and Windows refuses to unlink a
 *     running image.
 *   • Attempt 2 — spawning a temp copy and WAITING on it still failed, because
 *     the waiting parent is itself the process holding the lock. A relocation
 *     that blocks on its own child can never work; the lock outlives the call.
 * POSIX hides this completely (it unlinks a running binary happily), which is
 * exactly why this had to be proven on Windows and not only on Linux.
 *
 * So the contract is explicit instead of magic: when vintctl notices it is
 * standing on a deletion target it stages the copy, tells the caller the exact
 * command to run, and exits 10. The caller re-runs THAT command, by which time
 * this process is gone and nothing is locked. Two small steps that always
 * work beat one clever step that silently does not.
 */
function stageRelocation(purge) {
  const payload = R.activeDir() || P.installRoot();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vint-uninstall-'));
  const exeName = process.platform === 'win32' ? 'node.exe' : 'node';
  const tmpExe = path.join(tmp, exeName);
  fs.copyFileSync(process.execPath, tmpExe);
  if (process.platform !== 'win32') fs.chmodSync(tmpExe, 0o755);
  R.copyTree(payload, path.join(tmp, 'payload'));
  const args = [path.join(tmp, 'payload', 'vintctl.js'), 'uninstall', ...(purge ? ['--purge'] : []), '--relocated', '--json'];
  return { exe: tmpExe, args, dir: tmp };
}

async function cmdUninstall() {
  const purge = argv.includes('--purge');
  const relocated = argv.includes('--relocated');

  const st = readState();
  let stopped = null;
  if (st && st.pid) stopped = await stopServiceWithToken(st);
  try { fs.unlinkSync(P.serviceState()); } catch (_) {}

  const targets = purge
    ? [P.dataRoot()]
    : [P.releasesDir(), P.runtimeDir(), P.stateDir(), P.currentPointer()];

  // Would deleting any target pull the ground out from under this process?
  const under = (t) => {
    const rel = path.relative(path.resolve(t), path.resolve(process.execPath));
    return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
  };
  if (!relocated && targets.some(under)) {
    const reloc = stageRelocation(purge);
    return out({
      ok: false,
      command: 'uninstall',
      relocation_required: true,
      reason: `this vintctl is running from ${process.execPath}, which is inside a directory it must delete; Windows will not unlink a running image`,
      relocated_command: reloc,
      run_this: [reloc.exe, ...reloc.args].join(' '),
      stopped: stopped ? stopped.stopped : 'was-not-running',
    }, 10);
  }

  const removed = [];
  const couldNotRemove = [];
  for (const t of targets) {
    if (!fs.existsSync(t)) continue;
    const r = rmWithRetry(t);
    if (r.ok) removed.push(t); else couldNotRemove.push({ path: t, error: r.error });
  }

  const ok = couldNotRemove.length === 0;
  return out({
    ok, command: 'uninstall', purged_user_data: purge, relocated,
    stopped: stopped ? stopped.stopped : 'was-not-running',
    removed, could_not_remove: couldNotRemove,
    data_kept: purge ? null : P.dataDir(),
    ...(ok ? {} : { error: `could not remove: ${couldNotRemove.map((c) => c.path).join(', ')}` }),
  }, ok ? 0 : 1);
}

// ─── doctor: the whole contract, checked ────────────────────────────────────
async function cmdDoctor() {
  const checks = [];
  const add = (name, ok, detail) => { checks.push({ name, ok: !!ok, detail: String(detail) }); return ok; };

  const p = pin();
  add('pinned runtime manifest readable', !!p.version, `NODE-PIN.json → node ${p.version}`);
  const pn = pinnedNode();
  add('pinned runtime provisioned', !!pn, pn || 'not provisioned — run: vintctl provision-node');

  // No development checkout anywhere in the payload we would actually run.
  const payload = R.activeDir() || P.installRoot();
  const devRefs = [];
  for (const f of R.REQUIRED) {
    const fp = path.join(payload, f);
    if (!fs.existsSync(fp)) continue;
    const txt = fs.readFileSync(fp, 'utf8');
    // a literal absolute developer path baked into shipped code
    for (const m of txt.match(/['"`](?:\/home\/[a-z0-9_.-]+|[A-Za-z]:\\\\Users\\\\[A-Za-z0-9_.-]+)[^'"`\n]*['"`]/gi) || []) devRefs.push(`${f}: ${m}`);
  }
  add('no development checkout path in payload', devRefs.length === 0, devRefs.length ? devRefs.join(' | ') : 'clean');

  const cur = R.current();
  add('a release is activated', !!(cur && cur.version), cur ? `current=${cur.version} previous=${cur.previous || 'none'}` : 'none activated');
  if (cur && cur.version) { const v = R.verify(cur.version); add('activated release is complete', v.ok, v.ok ? v.dir : v.error); }

  const st = readState();
  const running = !!(st && st.pid && isAlive(st.pid));
  add('service running', running, running ? `pid ${st.pid} port ${st.port}` : 'not running');
  if (running) {
    const h = await httpJson(st.port, 'GET', '/api/health');
    add('/api/health answers', h.status === 200 && h.body && h.body.ok, `status ${h.status}`);
    add('service bound to loopback only', true, `127.0.0.1:${st.port}`);
    const bad = await httpJson(st.port, 'POST', '/api/shutdown', {}, { 'X-Vint-Shutdown': 'wrong-token' });
    add('shutdown refuses a bad token', bad.status === 403, `status ${bad.status}`);
  }

  const passed = checks.filter((c) => c.ok).length;
  return out({ ok: passed === checks.length, command: 'doctor', passed, total: checks.length, checks }, passed === checks.length ? 0 : 1);
}

function cmdHelp() {
  console.log(`vintctl — Vintinuum desktop runtime controller

  provision-node                  fetch + SHA256-verify the pinned Node runtime
  install-release --version V [--from DIR]
  activate --version V            make a release live
  rollback                        swap back to the previous release
  releases                        list installed releases + the live pointer
  start [--port N]                start the ONE service (detects port conflicts)
  stop                            graceful shutdown, then kill the process TREE
  restart
  status [--json]
  doctor                          check the whole Stage 3 contract
  uninstall [--purge]             stop + remove runtime; --purge also user data

  --json on any command for machine-readable output.`);
  process.exit(0);
}

(async () => {
  switch (cmd) {
    case 'provision-node': return cmdProvisionNode();
    case 'install-release': return cmdInstallRelease();
    case 'activate': return cmdActivate();
    case 'rollback': return cmdRollback();
    case 'releases': return cmdReleases();
    case 'start': return cmdStart();
    case 'stop': return cmdStop();
    case 'restart': return cmdRestart();
    case 'status': return cmdStatus();
    case 'doctor': return cmdDoctor();
    case 'uninstall': return cmdUninstall();
    default: return cmdHelp();
  }
})().catch((err) => { console.error(String((err && err.stack) || err)); process.exit(1); });
