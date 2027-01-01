'use strict';
/**
 * The only way the website check talks to the network.
 *
 * Every request passes the same gate: GET or HEAD only, host inside the site's
 * own scope, allowed by robots.txt, and at least `minGapMs` after the previous
 * request finished (redirect hops and retries included). Anything else throws
 * before a socket opens. Every request is logged, so a result file can prove it.
 * Certificates are always verified; a bad one is a finding, never bypassed.
 */
const http = require('http');
const https = require('https');
const zlib = require('zlib');
const { policyFor } = require('./robots');

const AGENT_TOKEN = 'SiteHealthCheck';
const USER_AGENT = `${AGENT_TOKEN}/1.0 (passive weekly site check)`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const redact = u => String(u).replace(/([?&][^=&]*(?:token|key|sig|auth|pass|secret|session|code)[^=&]*=)[^&#]*/gi, '$1…');

class PolicyError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

// One turnstile for the whole process: one request at a time, and the next may start
// only `gapMs` after the previous one finished. Counting from the previous *start* is
// not enough: a slow connect delivers that request late and the site sees two close
// together (measured 930 ms on a busy machine).
let gate = Promise.resolve(), lastEnd = -Infinity;
function inTurn(gapMs, send) {
  const turn = gate.then(async () => {
    for (let w; (w = lastEnd + gapMs - performance.now()) > 0;) await sleep(Math.ceil(w));
    try { return await send(); } finally { lastEnd = performance.now(); }
  });
  gate = turn.catch(() => {});
  return turn;
}

const TLS_CODES = /^(ERR_TLS_|CERT_|DEPTH_ZERO_|SELF_SIGNED_|UNABLE_TO_|EPROTO|ERR_SSL_)/;
function classify(err) {
  const c = err.code || '';
  if (err instanceof PolicyError) return 'policy';
  if (TLS_CODES.test(c)) return 'tls';
  if (c === 'ETIMEOUT' || c === 'ETIMEDOUT') return 'timeout';
  if (c === 'ENOTFOUND' || c === 'EAI_AGAIN') return 'dns';
  return 'network';
}

function inflate(buf, encoding, maxBytes) {
  const enc = (encoding || '').trim().toLowerCase();
  if (!enc || enc === 'identity') return { body: buf, cut: false };
  // SYNC_FLUSH: a body we stopped reading early still yields what arrived.
  const z = { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: maxBytes };
  try {
    if (enc === 'gzip' || enc === 'x-gzip') return { body: zlib.gunzipSync(buf, z), cut: false };
    if (enc === 'deflate') {
      try { return { body: zlib.inflateSync(buf, z), cut: false }; } catch (e) { if (e.code === 'ERR_BUFFER_TOO_LARGE') throw e; return { body: zlib.inflateRawSync(buf, z), cut: false }; }
    }
    if (enc === 'br') return { body: zlib.brotliDecompressSync(buf, { finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH, maxOutputLength: maxBytes }), cut: false };
  } catch (e) {
    const err = new Error(e.code === 'ERR_BUFFER_TOO_LARGE' ? `page expands to more than ${maxBytes} bytes` : `could not decompress ${enc} body: ${e.message}`);
    err.code = e.code === 'ERR_BUFFER_TOO_LARGE' ? 'EBODYTOOLARGE' : 'EDECODE';
    throw err;
  }
  const err = new Error(`unsupported content-encoding ${enc}`); err.code = 'EDECODE'; throw err;
}

function toText(buf, contentType) {
  const head = buf.subarray(0, 2048).toString('latin1');
  const label = (/charset\s*=\s*["']?([\w-]+)/i.exec(contentType || '') || /<meta[^>]{0,200}charset\s*=\s*["']?([\w-]+)/i.exec(head) || [])[1] || 'utf-8';
  try { return new TextDecoder(label).decode(buf); } catch { return new TextDecoder('utf-8').decode(buf); }
}

class Fetcher {
  constructor({ scope, minGapMs = 1000, timeoutMs = 20000, maxBytes = 5 * 1024 * 1024, maxRedirects = 8, retryWaitMs = 3000, maxRequests = 300, ca }) {
    if (!scope || !scope.length) throw new PolicyError('ENOSCOPE', 'a site needs an explicit scope');
    // +25ms so clock rounding can never show a request early
    Object.assign(this, { scope, minGapMs: Math.max(1000, minGapMs) + 25, timeoutMs, maxBytes, maxRedirects, retryWaitMs, maxRequests, ca });
    this.log = []; this.robots = new Map();
  }

  inScope(u) {
    u = new URL(u);
    return (u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password &&
      this.scope.some(s => u.host === s.host && u.pathname.startsWith(s.prefix || '/'));
  }

  async raw(method, url, { wantBody, isRobots } = {}) {
    if (method !== 'GET' && method !== 'HEAD') throw new PolicyError('EMETHOD', `${method} is not allowed: the check only reads`);
    const u = new URL(url);
    const hostOk = isRobots && u.pathname === '/robots.txt' && this.scope.some(s => s.host === u.host);
    if (!hostOk && !this.inScope(u)) throw new PolicyError('ESCOPE', `${u.host} is outside this site's scope`);
    if (this.log.length >= this.maxRequests) throw new PolicyError('EBUDGET', `request budget of ${this.maxRequests} reached`);
    return inTurn(Math.max(this.minGapMs, this.delayMs || 0), async () => {
      const entry = { n: this.log.length + 1, method, url: redact(url), at: new Date().toISOString(), status: null, ms: null, error: null };
      this.log.push(entry);
      const t0 = performance.now();
      try {
        const res = await this.exchange(method, u, wantBody, t0);
        entry.status = res.status;
        return res;
      } catch (e) {
        entry.error = e.code || e.message; e.kind = classify(e);
        throw e;
      } finally { entry.ms = Math.round(performance.now() - t0); }
    });
  }

  exchange(method, u, wantBody, t0) {
    return new Promise((resolve, reject) => {
      const mod = u.protocol === 'https:' ? https : http;
      let settled = false, req;
      const done = (fn, v) => { if (settled) return; settled = true; clearTimeout(timer); fn(v); };
      // One deadline for the whole exchange. A socket idle timeout never fires on a
      // server that drips a byte at a time.
      const timer = setTimeout(() => {
        const e = new Error(`no complete answer within ${this.timeoutMs}ms`); e.code = 'ETIMEOUT';
        done(reject, e); if (req) req.destroy();
      }, this.timeoutMs);
      req = mod.request(u, {
        method, agent: false, ca: this.ca,
        headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml,*/*;q=0.5', 'accept-encoding': 'gzip, br, deflate' },
      }, res => {
        const ttfbMs = Math.round(performance.now() - t0);
        let tls = null;
        if (u.protocol === 'https:') {
          const c = res.socket.getPeerCertificate();
          if (c && c.valid_to) tls = { validTo: new Date(c.valid_to).toISOString(), issuer: (c.issuer && (c.issuer.O || c.issuer.CN)) || null, protocol: res.socket.getProtocol() };
        }
        const base = { url: u.href, status: res.statusCode, headers: res.headers, ttfbMs, tls, transferBytes: 0, truncated: false };
        if (method === 'HEAD' || !wantBody) { done(resolve, base); res.destroy(); return; }
        const chunks = [];
        const finish = () => {
          if (settled) return;
          try {
            const { body } = inflate(Buffer.concat(chunks), res.headers['content-encoding'], this.maxBytes * 4);
            done(resolve, { ...base, body, decodedBytes: body.length, text: toText(body, res.headers['content-type']) });
          } catch (e) { done(reject, e); }
        };
        res.on('data', c => {
          if (settled || base.truncated) return;
          chunks.push(c); base.transferBytes += c.length;
          if (base.transferBytes > this.maxBytes) { base.truncated = true; finish(); res.destroy(); }
        });
        res.on('end', finish);
        res.on('aborted', () => { const e = new Error('connection closed before the page finished'); e.code = 'ECONNRESET'; done(reject, e); });
        res.on('error', e => done(reject, e));
      });
      req.on('error', e => done(reject, e));
      req.end();
    });
  }

  /** One polite retry for the failures that are usually momentary. */
  async once(method, url, opts) {
    const again = async ms => { await sleep(ms); return this.raw(method, url, opts); };
    let res;
    try { res = await this.raw(method, url, opts); } catch (e) {
      if (!['timeout', 'network'].includes(e.kind) || e.code === 'EDECODE' || e.code === 'EBODYTOOLARGE' || e.code === 'ECONNREFUSED') throw e;
      return again(this.retryWaitMs);
    }
    if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) {
      const ra = Number(res.headers['retry-after']);
      if (ra > 30) return res;                            // asked to stay away longer than we wait
      return again(Math.max(this.retryWaitMs, (ra || 0) * 1000));
    }
    return res;
  }

  async robotsFor(u) {
    const origin = new URL(u).origin;
    if (this.robots.has(origin)) return this.robots.get(origin);
    const rec = { origin, status: null, state: 'none', allows: () => true };
    this.robots.set(origin, rec);
    try {
      let url = origin + '/robots.txt', res;
      for (let hop = 0; ; hop++) {
        res = await this.once('GET', url, { wantBody: true, isRobots: true });
        const loc = res.status >= 300 && res.status < 400 && res.headers.location;
        if (!loc) break;
        const next = new URL(loc, url);
        if (hop >= 5 || next.pathname !== '/robots.txt' || !this.scope.some(s => s.host === next.host)) { res = { status: 404 }; rec.note = 'robots.txt redirects elsewhere; treated as absent'; break; }
        url = next.href;
      }
      rec.status = res.status;
      if (res.status >= 200 && res.status < 300 && !/text\/html/i.test(res.headers['content-type'] || '')) {
        const p = policyFor(res.text, AGENT_TOKEN);
        rec.state = 'rules'; rec.allows = p.allows; rec.crawlDelay = p.delay;
        this.delayMs = Math.max(this.delayMs || 0, Math.min(p.delay, 30) * 1000);
      } else if (res.status >= 500 || res.status === 429) { rec.state = 'unavailable'; rec.allows = () => false; }
    } catch (e) {
      if (e.kind === 'policy') throw e;
      rec.state = 'unreachable'; rec.error = e.code || e.message; rec.errorKind = e.kind; rec.cause = e; rec.allows = () => false;
    }
    return rec;
  }

  /** Follow redirects by hand so each hop passes the gate. */
  async fetch(method, url, opts = {}) {
    const hops = []; const seen = new Set();
    for (;;) {
      const u = new URL(url); u.hash = '';
      if (!this.inScope(u)) { const e = new PolicyError('ESCOPE', `${u.host} is outside this site's scope`); e.kind = 'policy'; e.hops = hops; e.target = u.href; throw e; }
      const rb = await this.robotsFor(u);
      if (rb.cause) { rb.cause.hops = hops; throw rb.cause; }   // the origin itself is down: say that, not "robots"
      if (!rb.allows(u.pathname + u.search)) { const e = new PolicyError('EROBOTS', rb.state === 'unavailable' ? 'robots.txt is failing, so nothing was read' : 'robots.txt asks not to read this'); e.kind = 'policy'; e.hops = hops; throw e; }
      seen.add(u.href);
      let res;
      try { res = await this.once(method, u.href, opts); } catch (e) { e.hops = hops; throw e; }
      const loc = [301, 302, 303, 307, 308].includes(res.status) && res.headers.location;
      if (!loc || opts.noFollow) return { ...res, hops };
      let next;
      try { next = new URL(loc, u); } catch { const e = new Error(`redirects to an unreadable address: ${loc.slice(0, 120)}`); e.code = 'EBADREDIRECT'; e.kind = 'redirect'; e.hops = hops; throw e; }
      next.hash = '';
      hops.push({ from: redact(u.href), to: redact(next.href), status: res.status });
      if (seen.has(next.href) || hops.length > this.maxRedirects) {
        const e = new Error(seen.has(next.href) ? 'redirect loop' : `more than ${this.maxRedirects} redirects`); e.code = 'EREDIRECTLOOP'; e.kind = 'redirect'; e.hops = hops; throw e;
      }
      url = next.href;
    }
  }
}

module.exports = { Fetcher, PolicyError, AGENT_TOKEN, USER_AGENT, redact };
