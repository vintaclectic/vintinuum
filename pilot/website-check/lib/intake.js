'use strict';
// Takes trial requests and keeps them in one local file. OFF unless it is told { enabled: true }.
//   GET  /api/website-check/status -> { open }
//   POST /api/website-check/apply  -> 201 { ref } | 400 { fields } | 409 | 413 | 415 | 429 | 503
// Works with plain node http and as Express middleware. It sends nothing to anyone.
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const BASE = '/api/website-check/';
const MAX_BODY = 8 * 1024, MAX_STORED = 500;
// Outside every repo on purpose: this repo is public and these are people's contact details.
const DEFAULT_STORE = path.join(os.homedir(), '.vintinuum', 'website-check', 'requests.jsonl');

const isOn = env => env.WEBSITE_CHECK_INTAKE === 'on';
const line = v => (typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : '');
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/;

function siteUrl(raw) {
  const t = line(raw);
  if (!t || t.length > 300 || /\s/.test(t)) return null;
  let u; try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`); } catch { return null; }
  const h = u.hostname.replace(/\.$/, '');
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port) return null;
  // A public name only: no IP addresses, no machine names, no reserved endings.
  if (h.length > 253 || !/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(h)) return null;
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|example|invalid|onion|arpa)$/.test(h)) return null;
  return `${u.protocol}//${h}${u.pathname}`; // the query is dropped: it can carry private tokens
}
const email = raw => {
  const t = line(raw);
  return t.length <= 254 && /^[^\s@<>()[\]\\,;:"]{1,64}@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(t) && !/^\.|\.\.|\.@/.test(t) ? t : null;
};

function validate(b, version) {
  const fields = {}, out = {};
  out.business = line(b.business);
  if (out.business.length < 2) fields.business = 'Enter your business name.';
  else if (out.business.length > 120 || CONTROL.test(out.business)) fields.business = 'Use up to 120 ordinary characters.';
  out.site = siteUrl(b.site);
  if (!out.site) fields.site = 'Enter the public address of the site, like www.yourbusiness.com.';
  out.email = email(b.email);
  if (!out.email) fields.email = 'Enter an email address, like name@yourbusiness.com.';
  out.worry = typeof b.worry === 'string' ? b.worry.normalize('NFC').replace(/\r\n?/g, '\n').trim() : '';
  if (out.worry.length < 3) fields.worry = 'Tell us what worries you about the site. One line is enough.';
  else if (out.worry.length > 1500 || CONTROL.test(out.worry)) fields.worry = 'Use up to 1,500 ordinary characters.';
  if (b.consent !== true) fields.consent = 'Tick the box to agree, or leave without sending.';
  const stale = !fields.consent && b.agreement !== version;
  return { fields, stale, value: out };
}

function createIntake({ enabled = false, store = DEFAULT_STORE, agreement, limit = 20, windowMs = 15 * 60e3, clientIp = r => r.socket.remoteAddress, now = Date.now } = {}) {
  if (!agreement) throw new Error('createIntake needs the agreement version');
  const hits = new Map();
  const reply = (res, code, body, head = {}) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...head }); res.end(JSON.stringify(body)); };
  const limited = ip => {
    const t = now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.until <= t) hits.delete(k);
    let h = hits.get(ip);
    if (!h || h.until <= t) hits.set(ip, h = { n: 0, until: t + windowMs });
    return ++h.n > limit ? Math.ceil((h.until - t) / 1000) : 0;
  };
  const body = req => new Promise((ok, no) => {
    if (req.body !== undefined) return ok(req.body); // a host app already parsed it
    let n = 0; const parts = [];
    req.on('data', d => { n += d.length; if (n > MAX_BODY) { req.pause(); no(Object.assign(new Error('too big'), { code: 413 })); } else parts.push(d); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { no(Object.assign(new Error('not JSON'), { code: 400 })); } });
    req.on('error', no);
  });
  const save = v => {
    const key = crypto.createHash('sha256').update(JSON.stringify([v.business, v.site, v.email.toLowerCase(), v.worry, agreement])).digest('hex').slice(0, 16);
    const have = list(store), same = have.find(r => r.key === key);
    if (same) return same.ref; // pressing send twice keeps one copy
    if (have.length >= MAX_STORED) throw Object.assign(new Error('store full'), { code: 503 });
    const ref = `WC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    fs.mkdirSync(path.dirname(store), { recursive: true, mode: 0o700 });
    fs.appendFileSync(store, JSON.stringify({ ref, key, at: new Date(now()).toISOString(), ...v, consent: { agreement, given: true } }) + '\n', { mode: 0o600 });
    return ref;
  };

  return async function intake(req, res, next) {
    const url = (req.originalUrl || req.url).split('?')[0];
    if (!url.startsWith(BASE)) return next ? next() : reply(res, 404, { error: 'Not found.' });
    const route = url.slice(BASE.length);
    if (route === 'status' && req.method === 'GET') return reply(res, 200, { open: enabled });
    if (route !== 'apply') return reply(res, 404, { error: 'Not found.' });
    if (req.method !== 'POST') return reply(res, 405, { error: 'Use POST.' }, { allow: 'POST' });
    if (!enabled) return reply(res, 503, { error: 'Requests are not open yet. Nothing was sent or kept.' });
    const wait = limited(clientIp(req));
    if (wait) return reply(res, 429, { error: `Too many tries from your connection. Try again in ${Math.ceil(wait / 60)} minutes.` }, { 'retry-after': String(wait) });
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return reply(res, 415, { error: 'Send the form as JSON.' });
    try {
      const b = await body(req);
      if (!b || typeof b !== 'object' || Array.isArray(b)) return reply(res, 400, { error: 'The form could not be read.' });
      // People never see this field. A program that fills in everything does.
      if (b.extra) return reply(res, 400, { error: 'The form could not be read. Reload the page and try again.' });
      const { fields, stale, value } = validate(b, agreement);
      if (Object.keys(fields).length) return reply(res, 400, { error: 'Some answers need another look. Nothing was sent.', fields });
      if (stale) return reply(res, 409, { error: 'The partner agreement has changed since you opened this page. Reload the page, read it again, then send.' });
      return reply(res, 201, { ref: save(value) });
    } catch (e) {
      if (e.code === 413) return reply(res, 413, { error: 'That is too long to send.' }, { connection: 'close' });
      if (e.code === 400) return reply(res, 400, { error: 'The form could not be read.' });
      if (e.code !== 503) console.error('website-check intake:', e.code || e.message); // never the person's details
      return reply(res, 503, { error: 'We could not save your request. Nothing was kept. Try again later.' });
    }
  };
}

const list = (store = DEFAULT_STORE) => { let t; try { t = fs.readFileSync(store, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } return t.split('\n').filter(Boolean).map(l => JSON.parse(l)); };
/** Takes one request out of the store for good. */
function remove(ref, store = DEFAULT_STORE) {
  const all = list(store), keep = all.filter(r => r.ref !== ref);
  if (keep.length === all.length) return false;
  const tmp = `${store}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, keep.map(r => JSON.stringify(r) + '\n').join(''), { mode: 0o600 });
  fs.renameSync(tmp, store);
  return true;
}
module.exports = { createIntake, validate, siteUrl, email, list, remove, isOn, DEFAULT_STORE };
