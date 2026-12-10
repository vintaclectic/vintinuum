'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createPublisher, loadCredentials, authorization, ACCOUNT, ASSETS, DEFAULT_ASSET, MIN_SPACING_MS } = require('./publish');
const INTRO = ASSETS['x-intro-a'];
const SEARCH = ASSETS['x-search-b'];
const NOW = '2026-12-10T23:40:00.000Z';
const page = a => a.destinationMarkers.join(' ');
const credentials = { TWITTER_API_KEY: 'fixture-key', TWITTER_API_SECRET: 'fixture-secret', TWITTER_ACCESS_TOKEN: 'fixture-token', TWITTER_ACCESS_SECRET: 'fixture-secret2' };
function setup(t, options = {}) {
  const { key: KEY, url: URL, text: TEXT, copy: COPY } = ASSETS[options.asset || DEFAULT_ASSET];
  const stateDir = options.stateDir || fs.mkdtempSync(path.join(os.tmpdir(), 'vox-publisher-test-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const calls = [];
  const respond = (data, status = 200, access = 'read-write') => new Response(JSON.stringify(data), { status, headers: { 'x-access-level': access } });
  const fetchImpl = async (url, init) => {
    calls.push({ url, method: init.method || 'GET', body: init.body });
    assert.equal(init.redirect, 'error');
    if (url.startsWith('https://api.x.com/')) assert.match(init.headers.Authorization, /^OAuth /);
    else assert.equal(init.headers, undefined, 'no OAuth header reaches destination');
    if (options.hook) {
      const custom = await options.hook(url, init, respond);
      if (custom) return custom;
    }
    if (url.endsWith('/2/users/me')) return respond({ data: options.identity || ACCOUNT }, options.identityStatus || 200, options.access || 'read-write');
    if (url === URL) return new Response(options.page ?? page(ASSETS[options.asset || DEFAULT_ASSET]), { status: options.destinationStatus || 200 });
    if (url.includes('/tweets?max_results')) return respond(options.history || { meta: { result_count: 0 } });
    if (init.method === 'POST') {
      if (options.postThrows) throw new Error('SECRET-DO-NOT-LOG');
      return respond(options.postBody || { data: { id: '12345', text: TEXT } }, options.postStatus || 201);
    }
    if (url.includes('/2/tweets/12345')) return respond(options.readback || { data: { id: '12345', author_id: ACCOUNT.id, text: COPY + '\n\nhttps://t.co/abc', entities: { urls: [{ url: 'https://t.co/abc', expanded_url: URL }] } } }, options.readbackStatus || 200);
    throw new Error('unexpected fixture URL ' + url);
  };
  return { publisher: createPublisher({ asset: options.asset, stateDir, credentials, fetchImpl, now: options.now || (() => NOW) }), stateDir, calls,
    posts: () => calls.filter(c => c.method === 'POST'),
    ledger: () => JSON.parse(fs.readFileSync(path.join(stateDir, KEY + '.json'), 'utf8')) };
}
// Original single-asset suite, run unchanged in behaviour against every asset independently.
for (const { name, key: KEY, url: URL, text: TEXT, copy: COPY } of Object.values(ASSETS)) {
test(`${name}: publishes only exact authorized asset and verifies author, expanded text and receipt`, async t => {
  const s = setup(t, { asset: name }); const result = await s.publisher.run('publish');
  assert.equal(result.state, 'verified'); assert.equal(result.receipt.url, 'https://x.com/VintaAI/status/12345');
  assert.deepEqual(JSON.parse(s.posts()[0].body), { text: TEXT }); assert.equal(s.posts().length, 1);
  assert.equal(s.ledger().state, 'verified');
  assert.equal(fs.statSync(path.join(s.stateDir, KEY + '.json')).mode & 0o777, 0o600);
  assert.ok(!JSON.stringify(result).includes('fixture-secret'));
});
test(`${name}: inspect verifies identity and eligibility without any POST or ledger`, async t => {
  const s = setup(t, { asset: name }); const r = await s.publisher.run('inspect');
  assert.equal(r.ledger_state, 'not_attempted'); assert.equal(r.account.id, ACCOUNT.id); assert.equal(s.posts().length, 0);
  assert.equal(fs.existsSync(path.join(s.stateDir, KEY + '.json')), false);
});
for (const [label, options, code] of [
  ['wrong account ID', { identity: { ...ACCOUNT, id: '999' } }, 'account_mismatch'],
  ['changed handle requires identity review', { identity: { ...ACCOUNT, username: 'other' } }, 'account_mismatch'],
  ['expired credentials', { identityStatus: 401 }, 'api_http_401'],
  ['app-only or unsupported authentication', { identityStatus: 403 }, 'api_http_403'],
  ['read-only grant', { access: 'read' }, 'permission_not_minimum_read_write'],
  ['overbroad DM grant', { access: 'read-write-directmessages' }, 'permission_not_minimum_read_write'],
  ['missing access level', { access: 'unknown' }, 'permission_not_minimum_read_write'],
  ['broken destination', { destinationStatus: 503 }, 'destination_http_503'],
  ['unread pagination', { history: { meta: { result_count: 0, next_token: 'next' } } }, 'campaign_history_incomplete'],
  ['partial provider errors', { history: { errors: [{}], meta: { result_count: 0 } } }, 'campaign_history_incomplete'],
  ['invalid history', { history: { data: [{}], meta: { result_count: 1 } } }, 'campaign_already_posted'],
  ['same copy already exists on platform', { history: { data: [{ text: COPY }], meta: { result_count: 1 } } }, 'campaign_already_posted'],
  ['same campaign already exists with different text', { history: { data: [{ text: 'earlier asset', entities: { urls: [{ expanded_url: URL }] } }], meta: { result_count: 1 } } }, 'campaign_already_posted']
]) test(`${name}: ` + label + ' refuses without POST', async t => {
  const s = setup(t, { asset: name, ...options }); await assert.rejects(s.publisher.run('publish'), { code }); assert.equal(s.posts().length, 0);
});
test(`${name}: unknown actions cannot send custom messages or replies`, async t => {
  const s = setup(t, { asset: name }); await assert.rejects(s.publisher.run('reply'), { code: 'action_refused' }); assert.equal(s.calls.length, 0);
});
test(`${name}: duplicate retry and independent process instance both refuse`, async t => {
  const s = setup(t, { asset: name }); await s.publisher.run('publish');
  await assert.rejects(s.publisher.run('publish'), { code: 'duplicate_or_unresolved_attempt' });
  const other = createPublisher({ asset: name, stateDir: s.stateDir, credentials, fetchImpl: () => assert.fail('must not reach API') });
  await assert.rejects(other.run('publish'), { code: 'duplicate_or_unresolved_attempt' }); assert.equal(s.posts().length, 1);
});
test(`${name}: concurrent publishers share atomic lock`, async t => {
  let release, started;
  const entered = new Promise(r => { started = r; });
  const hold = new Promise(r => { release = r; });
  const s = setup(t, { asset: name, hook: async url => { if (url.endsWith('/users/me')) { started(); await hold; } } });
  const first = s.publisher.run('publish'); await entered;
  await assert.rejects(s.publisher.run('publish'), { code: 'publishing_locked' }); release(); await first;
  assert.equal(s.posts().length, 1);
});
for (const [label, options, state, code] of [
  ['network timeout after POST', { postThrows: true }, 'uncertain', 'api_network_uncertain'],
  ['server 500 after POST', { postStatus: 500 }, 'uncertain', 'api_http_500'],
  ['invalid platform receipt', { postBody: { data: {} } }, 'uncertain', 'create_receipt_invalid'],
  ['write scope or platform refusal', { postStatus: 403 }, 'rejected', 'api_http_403'],
  ['rate limit', { postStatus: 429 }, 'rejected', 'api_http_429']
]) test(`${name}: ` + label + ' is durable and never auto-retried', async t => {
  const s = setup(t, { asset: name, ...options }); await assert.rejects(s.publisher.run('publish'), { code }); assert.equal(s.ledger().state, state);
  assert.equal(s.ledger().receipt, undefined); await assert.rejects(s.publisher.run('publish'), { code: 'duplicate_or_unresolved_attempt' }); assert.equal(s.posts().length, 1);
  assert.ok(!JSON.stringify(s.ledger()).includes('SECRET-DO-NOT-LOG'));
});
for (const [label, options] of [
  ['readback outage', { readbackStatus: 503 }],
  ['wrong readback author', { readback: { data: { id: '12345', author_id: '999', text: TEXT } } }],
  ['wrong readback text', { readback: { data: { id: '12345', author_id: ACCOUNT.id, text: 'wrong' } } }]
]) test(`${name}: ` + label + ' keeps real receipt without marking verified', async t => {
  const s = setup(t, { asset: name, ...options }); const r = await s.publisher.run('publish'); assert.equal(r.state, 'published'); assert.equal(r.receipt.id, '12345');
  await assert.rejects(s.publisher.run('publish'), { code: 'duplicate_or_unresolved_attempt' }); assert.equal(s.posts().length, 1);
});
test(`${name}: readback retry is GET only`, async t => {
  const s = setup(t, { asset: name }); await s.publisher.run('publish'); await s.publisher.run('readback'); assert.equal(s.posts().length, 1);
});
test(`${name}: corrupt ledger fails closed`, async t => {
  const s = setup(t, { asset: name }); fs.writeFileSync(path.join(s.stateDir, KEY + '.json'), '{broken', { mode: 0o600 });
  await assert.rejects(s.publisher.run('publish'), { code: 'ledger_unreadable' }); assert.equal(s.calls.length, 0);
});
test(`${name}: symlink ledger fails closed`, async t => {
  const s = setup(t, { asset: name }); fs.symlinkSync('/etc/passwd', path.join(s.stateDir, KEY + '.json'));
  await assert.rejects(s.publisher.run('publish'), { code: 'ledger_unreadable' }); assert.equal(s.calls.length, 0);
});
test(`${name}: shared-writable state fails closed`, async t => {
  const s = setup(t, { asset: name }); fs.chmodSync(s.stateDir, 0o777);
  await assert.rejects(s.publisher.run('publish'), { code: 'state_permissions_unsafe' }); assert.equal(s.calls.length, 0);
});
}
test('credential parsing reads only named existing fields; missing and duplicate values refuse', t => {
  const s = setup(t); const file = path.join(s.stateDir, 'env');
  fs.writeFileSync(file, Object.entries(credentials).map(([k, v]) => `${k}="${v}"`).join('\n') + '\nUNRELATED_SECRET=not-exported\n');
  assert.deepEqual(loadCredentials(file), credentials);
  fs.appendFileSync(file, 'TWITTER_API_KEY=duplicate\n'); assert.throws(() => loadCredentials(file), { code: 'credentials_ambiguous' });
  fs.writeFileSync(file, 'TWITTER_API_KEY=only-one'); assert.throws(() => loadCredentials(file), { code: 'credentials_missing' });
});
test('OAuth signing includes query and refuses other origins', () => {
  assert.notEqual(authorization('GET', 'https://api.x.com/2/users/me?a=1', credentials, 'n', 1), authorization('GET', 'https://api.x.com/2/users/me?a=2', credentials, 'n', 1));
  assert.throws(() => authorization('GET', 'https://evil.example/2/users/me', credentials), { code: 'api_origin_refused' });
});

// --- Cross-asset behaviour ---
const introId = '2130856220936352202';
const introRow = (extra = {}) => ({ key: INTRO.key, campaign: 'Q4435PN', asset: INTRO.name, hash: INTRO.hash, account_id: ACCOUNT.id, state: 'verified',
  receipt: { id: introId }, published_at: '2026-12-10T02:44:46.830Z', ...extra });
const introPost = (extra = {}) => ({ id: introId, created_at: '2026-12-10T02:44:46.000Z', text: INTRO.copy + '\n\nhttps://t.co/a', entities: { urls: [{ url: 'https://t.co/a', expanded_url: INTRO.url }] }, ...extra });
const historyOf = (...data) => ({ data, meta: { result_count: data.length } });
function afterIntro(t, options = {}, row = introRow()) {
  const s = setup(t, { asset: SEARCH.name, history: historyOf(introPost()), ...options });
  s.introPath = path.join(s.stateDir, INTRO.key + '.json');
  if (row) fs.writeFileSync(s.introPath, JSON.stringify(row), { mode: 0o600 });
  return s;
}
test('intro hash and receipt key still match the production receipt', () => {
  assert.equal(INTRO.hash, 'c299e33a23bea989c0b90c311fd829392ced636ebc9bf38e5afd2e1a13e9810c');
  assert.equal(INTRO.key, '15806951-Q4435PN-x-intro-a'); assert.equal(DEFAULT_ASSET, INTRO.name);
});
test('assets are distinct and fit one post with the fixed t.co length', () => {
  for (const f of ['key', 'hash', 'url', 'copy']) assert.equal(new Set(Object.values(ASSETS).map(a => a[f])).size, Object.keys(ASSETS).length);
  for (const a of Object.values(ASSETS)) assert.ok(a.copy.length + 2 + 23 <= 280);
});
test('search asset publishes beside a verified intro and leaves its receipt byte-identical', async t => {
  const s = afterIntro(t); const before = fs.readFileSync(s.introPath);
  const r = await s.publisher.run('publish');
  assert.equal(r.state, 'verified'); assert.deepEqual(r.eligible.prior_receipts, [introId]); assert.equal(s.posts().length, 1);
  assert.deepEqual(JSON.parse(s.posts()[0].body), { text: SEARCH.text });
  assert.deepEqual(fs.readFileSync(s.introPath), before); assert.equal(s.ledger().asset, SEARCH.name);
});
test('after both are sent each asset refuses a resend without any request', async t => {
  const s = afterIntro(t); await s.publisher.run('publish');
  for (const asset of Object.keys(ASSETS)) {
    const again = createPublisher({ asset, stateDir: s.stateDir, credentials, fetchImpl: () => assert.fail('must not reach API') });
    await assert.rejects(again.run('publish'), { code: 'duplicate_or_unresolved_attempt' });
  }
  assert.equal(s.posts().length, 1);
});
test('lock is shared across assets', async t => {
  const s = afterIntro(t); fs.writeFileSync(path.join(s.stateDir, 'publish.lock'), '', { mode: 0o600 });
  await assert.rejects(s.publisher.run('publish'), { code: 'publishing_locked' }); assert.equal(s.calls.length, 0);
});
for (const state of ['pending', 'uncertain', 'rejected', 'published']) test(`unsettled intro (${state}) blocks the search asset`, async t => {
  const s = afterIntro(t, {}, introRow({ state })); await assert.rejects(s.publisher.run('publish'), { code: 'other_asset_unresolved' }); assert.equal(s.posts().length, 0);
});
for (const [label, options, row, code] of [
  ['lost intro receipt with intro on platform', {}, null, 'campaign_already_posted'],
  ['tampered intro receipt', {}, introRow({ hash: 'x' }), 'ledger_invalid'],
  ['verified intro missing from history', { history: { meta: { result_count: 0 } } }, introRow(), 'prior_receipt_not_in_history'],
  ['unreceipted extra campaign post', { history: historyOf(introPost(), introPost({ id: '99', text: 'other' })) }, introRow(), 'campaign_already_posted'],
  ['search copy already on platform', { history: historyOf(introPost(), { id: '98', created_at: '2026-12-10T01:00:00Z', text: SEARCH.copy }) }, introRow(), 'campaign_already_posted'],
  ['search link already on platform', { history: historyOf(introPost(), { id: '97', created_at: '2026-12-10T01:00:00Z', text: 'x', entities: { urls: [{ expanded_url: SEARCH.url }] } }) }, introRow(), 'campaign_already_posted'],
  ['recent unrelated post on the account', { history: historyOf(introPost(), { id: '96', created_at: '2026-12-10T22:00:00Z', text: 'unrelated' }) }, introRow(), 'posting_spacing_not_met'],
  ['undated history', { history: historyOf(introPost({ created_at: undefined })) }, introRow(), 'campaign_history_invalid'],
  ['one millisecond under the spacing floor', { now: () => new Date(Date.parse(introRow().published_at) + MIN_SPACING_MS - 1).toISOString() }, introRow(), 'posting_spacing_not_met'],
  ['guide no longer supports the copy', { page: 'DirHaven' }, introRow(), 'destination_content_mismatch']
]) test(label + ' refuses the search asset without POST', async t => {
  const s = afterIntro(t, options, row); await assert.rejects(s.publisher.run('publish'), { code }); assert.equal(s.posts().length, 0);
  assert.equal(fs.existsSync(path.join(s.stateDir, SEARCH.key + '.json')), false);
});
test('spacing floor itself is eligible', async t => {
  const s = afterIntro(t, { now: () => new Date(Date.parse(introRow().published_at) + MIN_SPACING_MS).toISOString() });
  assert.equal((await s.publisher.run('inspect')).eligibility.hours_since_last_post, 20); assert.equal(s.posts().length, 0);
});
test('unknown or inherited asset names refuse', () => {
  for (const asset of ['x-source-c', 'constructor', '__proto__', '../x', '']) assert.throws(() => createPublisher({ asset, credentials }), { code: 'asset_refused' });
});
