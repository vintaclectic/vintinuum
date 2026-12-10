#!/usr/bin/env node
'use strict';
// Owner-local, single-campaign publishing lane. No server endpoint or arbitrary copy.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const API = 'https://api.x.com';
const STATE = '/home/vinta/.claude/council-loop/state/vox-dirhaven-publisher';
const CREDENTIALS = '/home/vinta/dircomedia/backend/.env';
const ACCOUNT = Object.freeze({ id: '15806951', username: 'VintaAI' });
const CAMPAIGN = 'Q4435PN';
const CAMPAIGN_TAG = 'utm_campaign=q4435pn_launch';
// DGZSN3J decision: the strategy says no bursts but names no interval. 20h keeps at most one post per daily run.
const MIN_SPACING_MS = 20 * 60 * 60 * 1000;
// Reviewed copy only. Adding an asset is a code change; the CLI accepts a name, never text.
function asset(name, copy, url, authorization, destinationMarkers) {
  const text = copy + '\n\n' + url;
  return Object.freeze({ name, copy, url, text, authorization, destinationMarkers: Object.freeze(destinationMarkers),
    hash: crypto.createHash('sha256').update(text).digest('hex'), key: `${ACCOUNT.id}-${CAMPAIGN}-${name}` });
}
const ASSETS = Object.freeze(Object.fromEntries([
  asset('x-intro-a',
    "we're building DirHaven for finding public directories and exploring the files inside them. start with a filename or topic, then check the source. public access still isn't a licence.",
    'https://dirhaven.com/discover/?utm_source=x&utm_medium=organic_social&utm_campaign=q4435pn_launch&utm_content=intro_a',
    'SFQB4J5 relevant DirHaven X promotion; Q4435PN X A original post', ['DirHaven']),
  asset('x-search-b',
    "a vague filename is a rough starting point. try the most distinctive phrase you remember, inspect the source, then look at the parent folder. that's the workflow our DirHaven search guide walks through.",
    'https://dirhaven.com/discover/file-search/?utm_source=x&utm_medium=organic_social&utm_campaign=q4435pn_launch&utm_content=search_b',
    'DGZSN3J next DirHaven X asset; Q4435PN X B original post', ['DirHaven', 'most distinctive detail', 'Inspect the result title and source', 'View Dir'])
].map(a => [a.name, a])));
const DEFAULT_ASSET = 'x-intro-a'; // Keeps the original one-argument commands pointing at the original receipt.
const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
class Refusal extends Error {
  constructor(code, status) { super(code); this.code = code; if (status) this.status = status; }
}
function refuse(code, status) { throw new Refusal(code, status); }
function loadCredentials(file = CREDENTIALS) {
  const keys = ['TWITTER_API_KEY', 'TWITTER_API_SECRET', 'TWITTER_ACCESS_TOKEN', 'TWITTER_ACCESS_SECRET'];
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { refuse('credentials_unreadable'); }
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const i = line.indexOf('=');
    const key = line.slice(0, i).trim();
    if (i < 0 || !keys.includes(key)) continue;
    if (key in values) refuse('credentials_ambiguous');
    let value = line.slice(i + 1).trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    if (!value || /[\s\x00-\x1f]/.test(value)) refuse('credentials_invalid');
    values[key] = value;
  }
  if (!keys.every(k => values[k])) refuse('credentials_missing');
  return values;
}
function authorization(method, url, credentials, nonce = crypto.randomBytes(16).toString('hex'), now = Math.floor(Date.now() / 1000)) {
  const u = new global.URL(url);
  // Credentials must never leave the API origin; no caller-selected host/path.
  if (u.origin !== API) refuse('api_origin_refused');
  const p = {
    oauth_consumer_key: credentials.TWITTER_API_KEY, oauth_nonce: nonce,
    oauth_signature_method: 'HMAC-SHA1', oauth_timestamp: String(now),
    oauth_token: credentials.TWITTER_ACCESS_TOKEN, oauth_version: '1.0'
  };
  const pairs = [...Object.entries(p), ...u.searchParams].map(([k, v]) => [enc(k), enc(v)]);
  pairs.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
  const params = pairs.map(([k, v]) => `${k}=${v}`).join('&');
  const base = `${method}&${enc(u.origin + u.pathname)}&${enc(params)}`;
  p.oauth_signature = crypto.createHmac('sha1', enc(credentials.TWITTER_API_SECRET) + '&' + enc(credentials.TWITTER_ACCESS_SECRET)).update(base).digest('base64');
  return 'OAuth ' + Object.keys(p).sort().map(k => `${enc(k)}="${enc(p[k])}"`).join(', ');
}
function createPublisher({ asset: assetName = DEFAULT_ASSET, stateDir = STATE, credentials, fetchImpl = global.fetch, now = () => new Date().toISOString() } = {}) {
  if (!Object.hasOwn(ASSETS, assetName)) refuse('asset_refused');
  const ASSET = ASSETS[assetName];
  const pathFor = a => path.join(stateDir, a.key + '.json');
  const ledgerPath = pathFor(ASSET);
  const lockPath = path.join(stateDir, 'publish.lock');
  function directory() {
    try {
      fs.mkdirSync(stateDir, { mode: 0o700 });
    } catch (e) { if (e.code !== 'EEXIST') refuse('state_unavailable'); }
    const st = fs.lstatSync(stateDir);
    if (!st.isDirectory() || st.isSymbolicLink() || (st.mode & 0o077) || st.uid !== process.getuid()) refuse('state_permissions_unsafe');
  }
  function readLedger(a = ASSET) {
    try {
      const fd = fs.openSync(pathFor(a), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      try {
        const st = fs.fstatSync(fd);
        if (!st.isFile() || (st.mode & 0o077) || st.uid !== process.getuid()) refuse('ledger_permissions_unsafe');
        const row = JSON.parse(fs.readFileSync(fd, 'utf8'));
        if (row.key !== a.key || row.hash !== a.hash || row.account_id !== ACCOUNT.id || !['pending', 'uncertain', 'rejected', 'published', 'verified'].includes(row.state)) refuse('ledger_invalid');
        return row;
      } finally { fs.closeSync(fd); }
    } catch (e) {
      if (e.code === 'ENOENT') return null;
      if (e instanceof Refusal) throw e;
      refuse('ledger_unreadable');
    }
  }
  function persist(row, first = false) {
    // fsync the intent before POST; rename and fsync directory before releasing lock.
    const target = first ? ledgerPath : ledgerPath + '.tmp';
    let fd;
    try {
      fd = fs.openSync(target, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
      fs.writeFileSync(fd, JSON.stringify(row, null, 2) + '\n');
      fs.fsyncSync(fd);
    } finally { if (fd !== undefined) fs.closeSync(fd); }
    if (!first) fs.renameSync(target, ledgerPath);
    const dir = fs.openSync(stateDir, fs.constants.O_RDONLY);
    try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
  }
  async function api(method, resource, body) {
    const url = API + resource;
    let response;
    try {
      response = await fetchImpl(url, {
        method, redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { Authorization: authorization(method, url, credentials), 'Content-Type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
    } catch { refuse('api_network_uncertain'); }
    if (!response.ok) refuse('api_http_' + response.status, response.status);
    let data;
    try { data = await response.json(); } catch { refuse('api_response_invalid'); }
    return { data, access: response.headers.get('x-access-level') };
  }
  async function identity() {
    const result = await api('GET', '/2/users/me');
    const user = result.data?.data;
    if (!user || user.id !== ACCOUNT.id || user.username !== ACCOUNT.username) refuse('account_mismatch');
    // OAuth1 minimum available posting permission: read-write, explicitly excluding DM grants.
    if (result.access !== 'read-write') refuse('permission_not_minimum_read_write');
    return { id: user.id, username: user.username, permission: result.access };
  }
  // Every other asset must be fully settled: a lost or rejected send is reconciled by hand first.
  function otherReceipts() {
    return Object.values(ASSETS).filter(a => a !== ASSET).flatMap(a => {
      const row = readLedger(a);
      if (!row) return [];
      if (row.state !== 'verified' || !/^[0-9]+$/.test(row.receipt?.id || '') || !Number.isFinite(Date.parse(row.published_at))) refuse('other_asset_unresolved');
      return [row];
    });
  }
  async function eligibility() {
    const others = otherReceipts();
    let r;
    try { r = await fetchImpl(ASSET.url, { redirect: 'error', signal: AbortSignal.timeout(15000) }); }
    catch { refuse('destination_unavailable'); }
    if (!r.ok) refuse('destination_http_' + r.status);
    const page = await r.text();
    if (!ASSET.destinationMarkers.every(m => page.includes(m))) refuse('destination_content_mismatch');
    // Full campaign window. Refuse partial history rather than assume unobserved pages are safe.
    const history = await api('GET', `/2/users/${ACCOUNT.id}/tweets?max_results=100&start_time=2026-12-09T00%3A00%3A00Z&tweet.fields=created_at,entities`);
    if (!history.data.meta || !Number.isInteger(history.data.meta.result_count) || history.data.errors || history.data.meta.next_token) refuse('campaign_history_incomplete');
    const posts = history.data.data || [];
    if (!Array.isArray(posts) || posts.length !== history.data.meta.result_count) refuse('campaign_history_invalid');
    const links = p => (p.entities?.urls || []).map(u => u.expanded_url || '');
    if (posts.some(p => typeof p.text !== 'string' || p.text.includes(ASSET.copy.slice(0, 80)) || links(p).includes(ASSET.url))) refuse('campaign_already_posted');
    // Any other campaign post must be one of our verified receipts, and every receipt must be visible.
    const known = new Set(others.map(o => o.receipt.id));
    if (posts.some(p => !known.has(p.id) && (links(p).some(l => l.includes(CAMPAIGN_TAG)) || Object.values(ASSETS).some(a => p.text.includes(a.copy.slice(0, 80)))))) refuse('campaign_already_posted');
    if ([...known].some(id => !posts.some(p => p.id === id))) refuse('prior_receipt_not_in_history');
    const times = [...posts.map(p => Date.parse(p.created_at)), ...others.map(o => Date.parse(o.published_at))];
    const current = Date.parse(now());
    if (!times.every(Number.isFinite) || !Number.isFinite(current)) refuse('campaign_history_invalid');
    const sinceLast = times.length ? current - Math.max(...times) : null;
    if (sinceLast !== null && sinceLast < MIN_SPACING_MS) refuse('posting_spacing_not_met');
    return { destination_status: r.status, campaign_posts_checked: posts.length, prior_receipts: [...known], hours_since_last_post: sinceLast === null ? null : Math.round(sinceLast / 36000) / 100 };
  }
  async function inspect() {
    directory();
    const ledger = readLedger();
    return { account: await identity(), campaign: CAMPAIGN, asset: ASSET.name, hash: ASSET.hash, text: ASSET.text, ledger_state: ledger?.state || 'not_attempted', ...(ledger ? {} : { eligibility: await eligibility() }) };
  }
  async function readback(row) {
    if (!/^[0-9]+$/.test(row?.receipt?.id || '')) refuse('receipt_missing');
    const result = await api('GET', `/2/tweets/${row.receipt.id}?tweet.fields=author_id,entities`);
    const post = result.data?.data;
    if (!post || result.data.errors || post.id !== row.receipt.id || post.author_id !== ACCOUNT.id || typeof post.text !== 'string') refuse('readback_mismatch');
    // X replaces the supplied URL with t.co. Expand only supplied, matching URL entities.
    let expanded = post.text;
    for (const u of post.entities?.urls || []) {
      if (u.expanded_url === ASSET.url && typeof u.url === 'string') expanded = expanded.replace(u.url, ASSET.url);
    }
    if (expanded !== ASSET.text) refuse('readback_text_mismatch');
    return { ...row, state: 'verified', verified_at: now() };
  }
  async function run(action) {
    if (!['inspect', 'publish', 'readback'].includes(action)) refuse('action_refused');
    if (action === 'inspect') return inspect();
    directory();
    let lock;
    try { lock = fs.openSync(lockPath, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600); }
    catch { refuse('publishing_locked'); }
    try {
      const existing = readLedger();
      if (action === 'readback') {
        await identity();
        const verified = await readback(existing);
        persist(verified);
        return verified;
      }
      if (existing) refuse('duplicate_or_unresolved_attempt');
      const account = await identity();
      const eligible = await eligibility();
      const row = { key: ASSET.key, campaign: CAMPAIGN, asset: ASSET.name, hash: ASSET.hash, account_id: account.id, account_username: account.username, permission: account.permission, authorization: ASSET.authorization, eligible, attempted_at: now(), state: 'pending' };
      persist(row, true);
      let posted;
      try {
        posted = await api('POST', '/2/tweets', { text: ASSET.text });
        const id = posted.data?.data?.id;
        if (!/^[0-9]+$/.test(id || '') || posted.data.errors) refuse('create_receipt_invalid');
        row.state = 'published';
        row.receipt = { id, url: `https://x.com/${ACCOUNT.username}/status/${id}` };
        row.published_at = now();
        persist(row);
      } catch (e) {
        // A timeout/5xx/invalid reply can follow an accepted POST. Never retry automatically.
        row.state = e.status >= 400 && e.status < 500 ? 'rejected' : 'uncertain';
        row.failure = e instanceof Refusal ? e.code : 'local_receipt_persistence_failed';
        persist(row);
        throw e;
      }
      try {
        const verified = await readback(row);
        persist(verified);
        return verified;
      } catch (e) {
        // A real creation receipt is retained even when a read fails. This is not a resend cue.
        return { ...row, readback: e instanceof Refusal ? e.code : 'readback_persistence_failed' };
      }
    } finally {
      fs.closeSync(lock);
      fs.unlinkSync(lockPath);
    }
  }
  return { run };
}
if (require.main === module) {
  (async () => {
    try {
      if (process.argv.length < 3 || process.argv.length > 4) refuse('usage_action_and_optional_asset');
      const result = await createPublisher({ asset: process.argv[3], credentials: loadCredentials() }).run(process.argv[2]);
      console.log(JSON.stringify(result, null, 2));
    } catch (e) {
      // Never stringify provider errors, credentials, headers or arbitrary exception messages.
      console.error(JSON.stringify({ status: 'refused', code: e instanceof Refusal ? e.code : 'local_state_failure', ...(e instanceof Refusal && e.status ? { http_status: e.status } : {}) }));
      process.exitCode = 1;
    }
  })();
}
module.exports = { createPublisher, loadCredentials, authorization, Refusal, ACCOUNT, ASSETS, DEFAULT_ASSET, MIN_SPACING_MS };
