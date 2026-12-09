'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   treekill.js — stop the service AND everything it spawned.

   STAGE 3 defect this fixes (3T2PGT4): the pre-Stage-3 shell's Windows branch
   of stop_brain() was `child.kill(); child.wait();` with an inline admission
   that a cleaner path "would post WM_CLOSE / use a job object". On Windows,
   TerminateProcess on the parent leaves its CHILDREN running — so quitting the
   app orphaned whatever the service had spawned, those orphans kept the port
   bound, and the next launch hit the conflict the fixed port could not survive.
   That is the "untested Windows stop behavior" the one-product report flagged.

   The order here is graceful-then-forceful, which is the only order that both
   lets the service flush its store and guarantees the process is gone:
     1. ask politely  — POST /api/shutdown so the service closes its own store
     2. wait, bounded — poll liveness, do not block forever
     3. force the TREE — Windows: `taskkill /PID <pid> /T /F` (/T = the whole
        tree, which is the part child.kill() missed). POSIX: SIGTERM then
        SIGKILL to the process GROUP (negative pid), not just the leader.
   ════════════════════════════════════════════════════════════════════════════ */

const { execFile } = require('child_process');
const http = require('http');

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

/** Is this pid still alive? signal 0 never delivers, it only tests. */
function isAlive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; }
  catch (err) { return err && err.code === 'EPERM'; } // EPERM = alive, not ours
}

function run(cmd, args, timeout = 15000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout, windowsHide: true }, (err, stdout, stderr) =>
      resolve({ ok: !err, stdout: String(stdout || ''), stderr: String(stderr || ''), err }));
  });
}

/** Step 1: ask the service to shut itself down cleanly. */
function requestShutdown(port, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const req = http.request(
      { host: '127.0.0.1', port, path: '/api/shutdown', method: 'POST', timeout: timeoutMs },
      (res) => { res.resume(); res.on('end', () => resolve(res.statusCode === 200)); }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.end();
  });
}

/** Step 3: kill the whole tree. Returns the method that actually ended it. */
async function forceKillTree(pid) {
  if (process.platform === 'win32') {
    const r = await run('taskkill', ['/PID', String(pid), '/T', '/F']);
    return { method: 'taskkill /T /F', ok: r.ok || !isAlive(pid), detail: (r.stdout + r.stderr).trim() };
  }
  // POSIX: negative pid = the process GROUP, so children die with the leader.
  for (const sig of ['SIGTERM', 'SIGKILL']) {
    try { process.kill(-pid, sig); } catch (_) { try { process.kill(pid, sig); } catch (_) {} }
    for (let i = 0; i < 25; i++) { if (!isAlive(pid)) return { method: sig, ok: true, detail: '' }; await sleep(100); }
  }
  return { method: 'SIGKILL', ok: !isAlive(pid), detail: '' };
}

/**
 * Stop the service completely.
 * @returns {Promise<{stopped:boolean, graceful:boolean, method:string, waitedMs:number}>}
 */
async function stopService({ pid, port, graceMs = 6000 } = {}) {
  if (!pid || !isAlive(pid)) return { stopped: true, graceful: true, method: 'already-stopped', waitedMs: 0 };

  const t0 = Date.now();
  let graceful = false;
  if (port) {
    const asked = await requestShutdown(port);
    if (asked) {
      while (Date.now() - t0 < graceMs) {
        if (!isAlive(pid)) { graceful = true; break; }
        await sleep(120);
      }
    }
  }
  if (!isAlive(pid)) {
    return { stopped: true, graceful, method: graceful ? 'POST /api/shutdown' : 'exited', waitedMs: Date.now() - t0 };
  }
  const forced = await forceKillTree(pid);
  // Give the OS a beat to reap, then confirm — we report what we OBSERVED.
  for (let i = 0; i < 20 && isAlive(pid); i++) await sleep(100);
  return { stopped: !isAlive(pid), graceful: false, method: forced.method, waitedMs: Date.now() - t0 };
}

module.exports = { stopService, forceKillTree, requestShutdown, isAlive };
