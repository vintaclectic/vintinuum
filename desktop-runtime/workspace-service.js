#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   workspace-service.js — THE ONE SERVICE the Vintinuum desktop starts.

   Stage 3 (3T2PGT4) requires the installer to "start ONE service". This is it:
   a single process, zero npm dependencies, bound to loopback only, serving the
   Stage 2 shared task/result contract (vintinuum-api/work-queue.js, ADJ3HQK)
   from a local append-only store.

   It is deliberately NOT the 40GB brain. MEASURED 2026-12-09: vintinuum-api is
   40GB on disk with a 420MB node_modules and a 20,668-line server.js, and the
   project's own standing rule is that the live brain runs on brain-srv and a
   second vintinuum-api on a user's machine is a duplicate. So the desktop ships
   the workspace/task half of the one-product core locally and talks to the
   brain over the network when a brain is configured.

   Endpoints (the same shapes every other client already speaks):
     GET    /api/health              → liveness + the port/pid/version it chose
     POST   /api/work/tasks          → enqueue   (extension "Send to Work Queue")
     GET    /api/work/tasks          → list      (work.html recent-tasks panel)
     GET    /api/work/tasks/:id      → fetch     (work.html / desktop result view)
     PATCH  /api/work/tasks/:id      → report    (a worker completing it)
     POST   /api/shutdown            → clean stop (token-gated, loopback only)

   SECURITY POSTURE: loopback bind, a Host allowlist so a hostile page cannot
   reach the service by DNS rebinding, and a per-start shutdown token so a web
   page cannot stop a user's service. These are the minimum for a service that
   runs unattended on a personal machine.
   ════════════════════════════════════════════════════════════════════════════ */

const http = require('http');
const fs = require('fs');
const crypto = require('crypto');
const P = require('./lib/paths');
const { pickPort } = require('./lib/portpick');
const { TaskStore } = require('./lib/store');

const SERVICE_VERSION = (() => {
  try { return require('./release.json').version; } catch (_) { return '0.0.0-dev'; }
})();

const STARTED_AT = Date.now();
const SHUTDOWN_TOKEN = crypto.randomBytes(24).toString('hex');

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    // This service is for the local app, never a third-party page.
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

/** Reject anything that did not address us as loopback (DNS-rebinding guard). */
function hostAllowed(req, port) {
  const h = String(req.headers.host || '').toLowerCase();
  return h === `127.0.0.1:${port}` || h === `localhost:${port}` || h === `[::1]:${port}`;
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', (c) => {
      n += c.length;
      if (n > limit) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (_) { reject(new Error('invalid JSON body')); }
    });
    req.on('error', reject);
  });
}

async function main() {
  P.ensureDirs();
  const store = new TaskStore(P.tasksStore());

  const preferred = parseInt(process.env.VINTINUUM_PORT, 10) || undefined;
  const pick = await pickPort(preferred ? { preferred } : {});
  if (!pick.port) {
    const msg = `no free port in range: probed ${pick.probed}, all in use (${pick.conflicts.map((c) => c.port + ':' + c.code).join(', ')})`;
    console.error(`[workspace-service] FATAL ${msg}`);
    fs.writeFileSync(P.serviceState(), JSON.stringify({ ok: false, error: msg, at: Date.now() }, null, 2));
    process.exit(2);
  }
  if (pick.conflicts.length) {
    console.error(`[workspace-service] port ${pick.preferred} was busy (${pick.conflicts.map((c) => c.port + ':' + c.code).join(', ')}) — moved to ${pick.port}`);
  }
  const PORT = pick.port;

  let closing = false;
  const server = http.createServer(async (req, res) => {
    if (!hostAllowed(req, PORT)) return send(res, 403, { ok: false, error: 'forbidden host' });

    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const p = url.pathname.replace(/\/+$/, '') || '/';
    const m = req.method;

    try {
      if (m === 'GET' && (p === '/api/health' || p === '/api/oracle/health')) {
        return send(res, 200, {
          ok: true, service: 'vintinuum-workspace', version: SERVICE_VERSION,
          port: PORT, pid: process.pid, uptime_ms: Date.now() - STARTED_AT,
          preferred_port: pick.preferred, port_conflicts: pick.conflicts, tasks: store.count(),
        });
      }
      if (m === 'POST' && p === '/api/shutdown') {
        const tok = req.headers['x-vint-shutdown'];
        if (tok !== SHUTDOWN_TOKEN) return send(res, 403, { ok: false, error: 'bad shutdown token' });
        send(res, 200, { ok: true, stopping: true });
        closing = true;
        setTimeout(() => { try { server.close(); } catch (_) {} process.exit(0); }, 60);
        return;
      }
      if (p === '/api/work/tasks') {
        if (m === 'POST') {
          const body = await readBody(req);
          const r = store.createTask(body);
          return send(res, r.ok ? 201 : 400, r);
        }
        if (m === 'GET') {
          return send(res, 200, store.listTasks({
            workspace: url.searchParams.get('workspace') || undefined,
            status: url.searchParams.get('status') || undefined,
            limit: url.searchParams.get('limit') || undefined,
          }));
        }
      }
      const one = p.match(/^\/api\/work\/tasks\/([^/]+)$/);
      if (one) {
        const id = decodeURIComponent(one[1]);
        if (m === 'GET') { const r = store.getTask(id); return send(res, r.ok ? 200 : 404, r); }
        if (m === 'PATCH') {
          const body = await readBody(req);
          const r = store.updateTask(id, body);
          return send(res, r.ok ? 200 : (r.error === 'not found' ? 404 : 400), r);
        }
      }
      return send(res, 404, { ok: false, error: 'no such endpoint' });
    } catch (err) {
      return send(res, 400, { ok: false, error: String((err && err.message) || err) });
    }
  });

  server.listen({ port: PORT, host: '127.0.0.1', exclusive: true }, () => {
    const state = {
      ok: true, service: 'vintinuum-workspace', version: SERVICE_VERSION,
      pid: process.pid, port: PORT, preferred_port: pick.preferred,
      port_conflicts: pick.conflicts, shutdown_token: SHUTDOWN_TOKEN,
      install_root: P.installRoot(), data_root: P.dataRoot(), started_at: STARTED_AT,
    };
    fs.writeFileSync(P.serviceState(), JSON.stringify(state, null, 2));
    console.log(`[workspace-service] listening on http://127.0.0.1:${PORT} (pid ${process.pid}, v${SERVICE_VERSION})`);
  });

  // Clean stop on a signal too, so a POSIX/dev run flushes exactly like Windows.
  for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, () => { if (!closing) { closing = true; try { server.close(); } catch (_) {} process.exit(0); } });
  }
}

main().catch((err) => { console.error('[workspace-service] FATAL', err); process.exit(1); });
