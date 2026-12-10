'use strict';
// Verification for the scoped Reddit lane. No network, no real credentials.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const L = require('./reddit.js');

const FAKE = { RC_ID: 'EXAMPLE_PLACEHOLDER_CLIENT_ID', RC_SECRET: 'EXAMPLE_PLACEHOLDER_CLIENT_SECRET', RC_PW: 'EXAMPLE_PLACEHOLDER_PASSWORD' };
const creds = { id: FAKE.RC_ID, secret: FAKE.RC_SECRET, password: FAKE.RC_PW, refresh: null };
const SECRETS = [FAKE.RC_SECRET, FAKE.RC_PW, 'EXAMPLE_PLACEHOLDER_BEARER'];

function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'reddit-lane-'));
  fs.chmodSync(d, 0o700);
  return d;
}
function res(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300, status,
    headers: { get: k => headers[k.toLowerCase()] ?? null },
    json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body))
  };
}
const OK_TOKEN = { access_token: 'EXAMPLE_PLACEHOLDER_BEARER', token_type: 'bearer', scope: 'identity submit', expires_in: 3600 };
const ME = { name: 'vintaclectic', id: 'abc123', is_suspended: false };
const EMPTY_HISTORY = { data: { children: [], after: null } };
const SUBMIT_OK = { json: { errors: [], data: { name: 't3_zzz111', url: 'https://www.reddit.com/user/vintaclectic/comments/zzz111/x/' } } };
function infoFor(overrides = {}) {
  return { data: { children: [{ data: { name: 't3_zzz111', author: 'vintaclectic', title: L.TITLE, selftext: L.BODY, ...overrides } }] } };
}

// routes: a map of matcher -> response, applied in order. Unmatched request fails the test.
function fetcher(routes, calls = []) {
  return async (url, opts = {}) => {
    calls.push({ url: String(url), method: opts.method || 'GET' });
    for (const [match, make] of routes) {
      if (String(url).includes(match)) return typeof make === 'function' ? make(opts) : make;
    }
    throw new Error('unexpected request: ' + url);
  };
}
const HAPPY = () => [
  ['/api/v1/access_token', res(200, OK_TOKEN)],
  ['/api/v1/me', res(200, ME, { 'x-oauth-scopes': 'identity submit' })],
  ['dirhaven.com/discover/', res(200, '<html>DirHaven discovery</html>')],
  ['/submitted', res(200, EMPTY_HISTORY)],
  ['/api/submit', res(200, SUBMIT_OK)],
  ['/api/info', res(200, infoFor())]
];
const make = (routes, dir, calls) => L.createPublisher({ stateDir: dir, credentials: creds, fetchImpl: fetcher(routes, calls), now: () => '2026-12-10T00:00:00.000Z' });
async function refusal(fn, code) {
  await assert.rejects(fn, e => { assert.strictEqual(e.code, code, `expected ${code}, got ${e.code}`); return true; });
}

test('pinned constants are the authorized campaign asset only', () => {
  assert.strictEqual(L.ACCOUNT.username, 'vintaclectic');
  assert.strictEqual(L.SUBREDDIT, 'u_vintaclectic');
  assert.match(L.BODY, /^disclosure: we're building DirHaven\./);
  assert.ok(L.BODY.includes(L.URL_DEST));
  assert.deepStrictEqual(L.REQUIRED_SCOPES, ['identity', 'submit']);
  assert.ok(L.FORBIDDEN_SCOPES.includes('privatemessages'));
  assert.match(L.HASH, /^[0-9a-f]{64}$/);
});
test('credentials: app id/secret are mandatory', () => {
  refusalSync(() => L.loadCredentials({ RC_PW: 'x' }), 'credentials_missing_app');
  refusalSync(() => L.loadCredentials({ RC_ID: 'a' }), 'credentials_missing_app');
});
test('credentials: a grant is mandatory', () => {
  refusalSync(() => L.loadCredentials({ RC_ID: 'a', RC_SECRET: 'b' }), 'credentials_missing_grant');
});
test('credentials: whitespace or control characters are refused', () => {
  refusalSync(() => L.loadCredentials({ RC_ID: 'a b', RC_SECRET: 'c', RC_PW: 'd' }), 'credentials_invalid');
  refusalSync(() => L.loadCredentials({ RC_ID: 'a', RC_SECRET: 'c', RC_PW: 'd\ne' }), 'credentials_invalid');
});
test('credentials: a refresh token is accepted and preferred', () => {
  const c = L.loadCredentials({ RC_ID: 'a', RC_SECRET: 'b', RC_REFRESH: 'r' });
  assert.strictEqual(c.refresh, 'r');
  assert.strictEqual(c.password, null);
});
function refusalSync(fn, code) {
  try { fn(); assert.fail('expected refusal ' + code); }
  catch (e) { assert.strictEqual(e.code, code, `expected ${code}, got ${e.code}`); }
}

test('a rejected app credential refuses with the HTTP status, never a retry', async () => {
  const dir = tmp(), calls = [];
  const p = make([['/api/v1/access_token', res(401, { error: 401 })]], dir, calls);
  await refusal(() => p.run('inspect'), 'token_http_401');
  assert.strictEqual(calls.length, 1);
});
test('a missing or non-bearer token is refused', async () => {
  await refusal(() => make([['/access_token', res(200, { token_type: 'bearer' })]], tmp()).run('inspect'), 'token_absent');
  await refusal(() => make([['/access_token', res(200, { access_token: 'x', token_type: 'mac', scope: 'identity submit' })]], tmp()).run('inspect'), 'token_type_unexpected');
});
test('an unreadable scope grant fails closed', async () => {
  await refusal(() => make([['/access_token', res(200, { access_token: 'x', scope: '' })]], tmp()).run('inspect'), 'token_scope_unreadable');
});
test('a grant without submit cannot publish', async () => {
  await refusal(() => make([['/access_token', res(200, { ...OK_TOKEN, scope: 'identity read' })]], tmp()).run('inspect'), 'scope_missing_submit');
  await refusal(() => make([['/access_token', res(200, { ...OK_TOKEN, scope: 'submit' })]], tmp()).run('inspect'), 'scope_missing_identity');
});
test('an over-broad grant is refused even though it would work', async () => {
  await refusal(() => make([['/access_token', res(200, { ...OK_TOKEN, scope: 'identity submit privatemessages' })]], tmp()).run('inspect'), 'scope_too_broad_privatemessages');
  await refusal(() => make([['/access_token', res(200, { ...OK_TOKEN, scope: 'identity submit modmail' })]], tmp()).run('inspect'), 'scope_too_broad_modmail');
});
test('a script-app wildcard grant is accepted for the required scopes', async () => {
  const routes = HAPPY();
  routes[0] = ['/access_token', res(200, { ...OK_TOKEN, scope: '*' })];
  const out = await make(routes, tmp()).run('inspect');
  assert.strictEqual(out.account.scopes, '*');
});
test('a different authenticated account is a refusal, not a fallback', async () => {
  const routes = HAPPY();
  routes[1] = ['/api/v1/me', res(200, { name: 'someone_else', id: 'x' })];
  await refusal(() => make(routes, tmp()).run('inspect'), 'account_mismatch');
});
test('a suspended account refuses before any write', async () => {
  const routes = HAPPY();
  routes[1] = ['/api/v1/me', res(200, { ...ME, is_suspended: true })];
  await refusal(() => make(routes, tmp()).run('publish'), 'account_suspended');
});
test('an over-broad live scope header is refused even when the token claimed less', async () => {
  const routes = HAPPY();
  routes[1] = ['/api/v1/me', res(200, ME, { 'x-oauth-scopes': 'identity submit vote' })];
  await refusal(() => make(routes, tmp()).run('inspect'), 'scope_too_broad_vote');
});
test('inspect reports the pinned placement and payload without publishing', async () => {
  const dir = tmp(), calls = [];
  const out = await make(HAPPY(), dir, calls).run('inspect');
  assert.strictEqual(out.account.username, 'vintaclectic');
  assert.strictEqual(out.subreddit, 'u_vintaclectic');
  assert.strictEqual(out.ledger_state, 'not_attempted');
  assert.strictEqual(out.hash, L.HASH);
  assert.ok(!calls.some(c => c.url.includes('/api/submit')));
  assert.strictEqual(fs.existsSync(path.join(dir, L.KEY + '.json')), false);
});
test('an unreachable or wrong destination blocks the campaign', async () => {
  let routes = HAPPY();
  routes[2] = ['dirhaven.com/discover/', res(503, 'down')];
  await refusal(() => make(routes, tmp()).run('inspect'), 'destination_http_503');
  routes = HAPPY();
  routes[2] = ['dirhaven.com/discover/', res(200, '<html>unrelated</html>')];
  await refusal(() => make(routes, tmp()).run('inspect'), 'destination_content_mismatch');
});
test('a partially readable history refuses rather than assuming it is clean', async () => {
  const routes = HAPPY();
  routes[3] = ['/submitted', res(200, { data: { children: [], after: 't3_more' } })];
  await refusal(() => make(routes, tmp()).run('publish'), 'campaign_history_incomplete');
  const bad = HAPPY();
  bad[3] = ['/submitted', res(200, { data: {} })];
  await refusal(() => make(bad, tmp()).run('publish'), 'campaign_history_invalid');
});
test('an already published asset is detected by title, body link or url', async () => {
  for (const row of [{ title: L.TITLE, selftext: '' }, { title: 'other', selftext: 'see ' + L.URL_DEST }, { title: 'other', selftext: '', url: L.URL_DEST }]) {
    const routes = HAPPY();
    routes[3] = ['/submitted', res(200, { data: { children: [{ data: row }], after: null } })];
    await refusal(() => make(routes, tmp()).run('publish'), 'campaign_already_posted');
  }
});
test('publish creates exactly one post, verifies it and records a durable receipt', async () => {
  const dir = tmp(), calls = [];
  const out = await make(HAPPY(), dir, calls).run('publish');
  assert.strictEqual(out.state, 'verified');
  assert.strictEqual(out.receipt.id, 't3_zzz111');
  assert.strictEqual(calls.filter(c => c.url.includes('/api/submit')).length, 1);
  const file = path.join(dir, L.KEY + '.json');
  assert.strictEqual(fs.statSync(file).mode & 0o777, 0o600);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.strictEqual(saved.state, 'verified');
  assert.strictEqual(saved.subreddit, 'u_vintaclectic');
  assert.ok(saved.authorization.includes('SFQB4J5'));
});
test('the intent is persisted before the post is attempted', async () => {
  const dir = tmp();
  const routes = HAPPY();
  routes[4] = ['/api/submit', () => {
    const row = JSON.parse(fs.readFileSync(path.join(dir, L.KEY + '.json'), 'utf8'));
    assert.strictEqual(row.state, 'pending');
    return res(200, SUBMIT_OK);
  }];
  await make(routes, dir).run('publish');
});
test('a second publish refuses as a duplicate and issues no platform write', async () => {
  const dir = tmp();
  await make(HAPPY(), dir).run('publish');
  const calls = [];
  await refusal(() => make(HAPPY(), dir, calls).run('publish'), 'duplicate_or_unresolved_attempt');
  assert.strictEqual(calls.filter(c => c.url.includes('/api/submit')).length, 0);
});
test('a platform-rejected submit is recorded as rejected, not retried', async () => {
  const dir = tmp();
  const routes = HAPPY();
  routes[4] = ['/api/submit', res(200, { json: { errors: [['SUBREDDIT_NOTALLOWED', 'no', 'sr']] } })];
  await refusal(() => make(routes, dir).run('publish'), 'create_rejected');
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, L.KEY + '.json'), 'utf8')).state, 'rejected');
});
test('a 5xx or network failure after the write is recorded uncertain, never resent', async () => {
  const dir = tmp();
  const routes = HAPPY();
  routes[4] = ['/api/submit', res(502, 'bad gateway')];
  await refusal(() => make(routes, dir).run('publish'), 'api_http_502');
  const row = JSON.parse(fs.readFileSync(path.join(dir, L.KEY + '.json'), 'utf8'));
  assert.strictEqual(row.state, 'uncertain');
  await refusal(() => make(HAPPY(), dir).run('publish'), 'duplicate_or_unresolved_attempt');
});
test('an unusable creation receipt is refused', async () => {
  const routes = HAPPY();
  routes[4] = ['/api/submit', res(200, { json: { errors: [], data: { name: 'not-an-id' } } })];
  await refusal(() => make(routes, tmp()).run('publish'), 'create_receipt_invalid');
});
test('readback refuses a post that is not ours or not our text', async () => {
  let routes = HAPPY();
  routes[5] = ['/api/info', res(200, infoFor({ author: 'impostor' }))];
  let out = await make(routes, tmp()).run('publish');
  assert.strictEqual(out.readback, 'readback_mismatch');
  assert.strictEqual(out.state, 'published');
  routes = HAPPY();
  routes[5] = ['/api/info', res(200, infoFor({ selftext: 'different text' }))];
  out = await make(routes, tmp()).run('publish');
  assert.strictEqual(out.readback, 'readback_text_mismatch');
});
test('a real receipt survives a failed readback and is not a resend cue', async () => {
  const dir = tmp();
  const routes = HAPPY();
  routes[5] = ['/api/info', res(200, { data: { children: [] } })];
  const out = await make(routes, dir).run('publish');
  assert.strictEqual(out.receipt.id, 't3_zzz111');
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, L.KEY + '.json'), 'utf8')).state, 'published');
  await refusal(() => make(HAPPY(), dir).run('publish'), 'duplicate_or_unresolved_attempt');
});
test('readback promotes a published row to verified', async () => {
  const dir = tmp();
  const routes = HAPPY();
  routes[5] = ['/api/info', res(200, { data: { children: [] } })];
  await make(routes, dir).run('publish');
  const out = await make(HAPPY(), dir).run('readback');
  assert.strictEqual(out.state, 'verified');
});
test('a concurrent run is refused by the lock', async () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'reddit-publish.lock'), '', { mode: 0o600 });
  await refusal(() => make(HAPPY(), dir).run('publish'), 'publishing_locked');
});
test('a tampered or foreign ledger is refused', async () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, L.KEY + '.json'), JSON.stringify({ key: L.KEY, hash: 'x', account_username: 'vintaclectic', state: 'verified' }), { mode: 0o600 });
  await refusal(() => make(HAPPY(), dir).run('publish'), 'ledger_invalid');
});
test('a world-readable state directory is refused', async () => {
  const dir = tmp();
  fs.chmodSync(dir, 0o755);
  await refusal(() => make(HAPPY(), dir).run('publish'), 'state_permissions_unsafe');
});
test('only the three bounded actions exist', async () => {
  for (const a of ['delete', 'reply', 'dm', 'post', '', 'INSPECT']) {
    await refusal(() => make(HAPPY(), tmp()).run(a), 'action_refused');
  }
});
test('no credential or bearer value appears in any returned result', async () => {
  const out = await make(HAPPY(), tmp()).run('publish');
  const text = JSON.stringify(out);
  for (const s of SECRETS) assert.strictEqual(text.includes(s), false, 'leaked a secret');
});
test('every request carries the declared user agent and the token origin is pinned', async () => {
  const seen = [];
  const f = async (url, opts = {}) => {
    seen.push({ url: String(url), ua: (opts.headers || {})['User-Agent'] || null });
    for (const [m, r] of HAPPY()) if (String(url).includes(m)) return r;
    throw new Error('unexpected ' + url);
  };
  await L.createPublisher({ stateDir: tmp(), credentials: creds, fetchImpl: f }).run('publish');
  const api = seen.filter(s => !s.url.includes('dirhaven.com'));
  assert.ok(api.every(s => s.ua === 'web:com.dirco.media:v1.0 (by /u/dircomedia)'));
  assert.ok(seen.some(s => s.url.startsWith('https://www.reddit.com/api/v1/access_token')));
  assert.ok(api.filter(s => s.url !== 'https://www.reddit.com/api/v1/access_token').every(s => s.url.startsWith('https://oauth.reddit.com/')));
});
test('a network failure at the token step is uncertain, never an assumed success', async () => {
  const p = L.createPublisher({ stateDir: tmp(), credentials: creds, fetchImpl: async () => { throw new Error('ECONNRESET'); } });
  await refusal(() => p.run('inspect'), 'token_network_uncertain');
});
