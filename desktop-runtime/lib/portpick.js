'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   portpick.js — port CONFLICT DETECTION for the one local service.

   STAGE 3 defect this fixes (3T2PGT4): the pre-Stage-3 shell hardcoded
   `const BRAIN_PORT: u16 = 8791;` (vintinuum-desktop/src-tauri/src/lib.rs) with
   no probe at all. On any machine already using 8791 — another copy of the app,
   an unrelated dev server, a VPN helper — the service died on bind and the
   splash just hung for its full 90s health timeout with no explanation.

   The probe is a REAL bind, not a connect. A connect-probe is wrong twice over:
   it reports "free" for a port held by a socket that is bound but not accepting,
   and it reports "busy" for a port where something transiently answers. Binding
   the exact address the service will bind is the only test that predicts what
   the service will experience, so that is what we do, and we bind without
   SO_REUSEADDR semantics that would mask a genuine conflict.
   ════════════════════════════════════════════════════════════════════════════ */

const net = require('net');

const DEFAULT_PREFERRED = 8791;   // honours the historical port when it is free
const DEFAULT_RANGE = [8791, 8891];
const HOST = '127.0.0.1';

/**
 * Can the service actually bind this port on the loopback interface?
 * Resolves { free: true } or { free: false, code: 'EADDRINUSE' | ... }.
 */
function probePort(port, host = HOST) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    srv.once('error', (err) => {
      try { srv.close(); } catch (_) {}
      done({ free: false, code: err && err.code ? err.code : 'EUNKNOWN' });
    });
    srv.once('listening', () => {
      srv.close(() => done({ free: true, code: null }));
    });
    // exclusive:true — do NOT let the OS share the port with another listener,
    // otherwise a conflict we must report would silently succeed.
    try {
      srv.listen({ port, host, exclusive: true });
    } catch (err) {
      done({ free: false, code: (err && err.code) || 'EUNKNOWN' });
    }
  });
}

/**
 * Pick the first bindable port: the preferred one if free, else the first free
 * port in the range. Returns the full probe trail so a caller can SHOW the user
 * which ports were in use rather than silently moving.
 *
 * @returns {Promise<{port:number|null, preferred:number, conflicts:Array<{port:number,code:string}>, probed:number}>}
 */
async function pickPort(opts = {}) {
  const preferred = Number.isInteger(opts.preferred) ? opts.preferred : DEFAULT_PREFERRED;
  const [lo, hi] = Array.isArray(opts.range) && opts.range.length === 2 ? opts.range : DEFAULT_RANGE;
  const host = opts.host || HOST;

  const conflicts = [];
  let probed = 0;

  const order = [preferred];
  for (let p = lo; p <= hi; p++) if (p !== preferred) order.push(p);

  for (const p of order) {
    probed++;
    const r = await probePort(p, host);
    if (r.free) return { port: p, preferred, conflicts, probed };
    conflicts.push({ port: p, code: r.code });
  }
  return { port: null, preferred, conflicts, probed };
}

module.exports = { probePort, pickPort, DEFAULT_PREFERRED, DEFAULT_RANGE };
