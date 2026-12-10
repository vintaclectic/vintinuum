'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createPublisher, loadCredentials, authorization, ACCOUNT, TEXT, COPY, URL, KEY } = require('./publish');
const credentials = { TWITTER_API_KEY: 'fixture-key', TWITTER_API_SECRET: 'fixture-secret', TWITTER_ACCESS_TOKEN: 'fixture-token', TWITTER_ACCESS_SECRET: 'fixture-secret2' };
function setup(t, options = {}) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vox-publisher-test-'));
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
    if (url === URL) return new Response('DirHaven discovery guide', { status: options.destinationStatus || 200 });
    if (url.includes('/tweets?max_results')) return respond(options.history || { meta: { result_count: 0 } });
    if (init.method === 'POST') {
      if (options.postThrows) throw new Error('SECRET-DO-NOT-LOG');
      return respond(options.postBody || { data: { id: '12345', text: TEXT } }, options.postStatus || 201);
    }
    if (url.includes('/2/tweets/12345')) return respond(options.readback || { data: { id: '12345', author_id: ACCOUNT.id, text: COPY + '\n\nhttps://t.co/abc', entities: { urls: [{ url: 'https://t.co/abc', expanded_url: URL }] } } }, options.readbackStatus || 200);
    throw new Error('unexpected fixture URL ' + url);
  };
  return { publisher: createPublisher({ stateDir, credentials, fetchImpl }), stateDir, calls,
    posts: () => calls.filter(c => c.method === 'POST'),
    ledger: () => JSON.parse(fs.readFileSync(path.join(stateDir, KEY + '.json'), 'utf8')) };
}
test('publishes only exact authorized asset and verifies author, expanded text and receipt', async t => {
  const s = setup(t); const result = await s.publisher.run('publish');
  assert.equal(result.state, 'verified'); assert.equal(result.receipt.url, 'https://x.com/VintaAI/status/12345');
  assert.deepEqual(JSON.parse(s.posts()[0].body), { text: TEXT }); assert.equal(s.posts().length, 1);
  assert.equal(s.ledger().state, 'verified');
  assert.equal(fs.statSync(path.join(s.stateDir, KEY + '.json')).mode & 0o777, 0o600);
  assert.ok(!JSON.stringify(result).includes('fixture-secret'));
});
test('inspect verifies identity and eligibility without any POST or ledger', async t => {
  const s = setup(t); const r = await s.publisher.run('inspect');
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
]) test(label + ' refuses without POST', async t => {
  const s = setup(t, options); await assert.rejects(s.publisher.run('publish'), { code }); assert.equal(s.posts().length, 0);
});
test('unknown actions cannot send custom messages or replies', async t => {
  const s = setup(t); await assert.rejects(s.publisher.run('reply'), { code: 'action_refused' }); assert.equal(s.calls.length, 0);
});
test('duplicate retry and independent process instance both refuse', async t => {
  const s = setup(t); await s.publisher.run('publish');
  await assert.rejects(s.publisher.run('publish'), { code: 'duplicate_or_unresolved_attempt' });
  const other = createPublisher({ stateDir: s.stateDir, credentials, fetchImpl: () => assert.fail('must not reach API') });
  await assert.rejects(other.run('publish'), { code: 'duplicate_or_unresolved_attempt' }); assert.equal(s.posts().length, 1);
});
test('concurrent publishers share atomic lock', async t => {
  let release, started;
  const entered = new Promise(r => { started = r; });
  const hold = new Promise(r => { release = r; });
  const s = setup(t, { hook: async url => { if (url.endsWith('/users/me')) { started(); await hold; } } });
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
]) test(label + ' is durable and never auto-retried', async t => {
  const s = setup(t, options); await assert.rejects(s.publisher.run('publish'), { code }); assert.equal(s.ledger().state, state);
  assert.equal(s.ledger().receipt, undefined); await assert.rejects(s.publisher.run('publish'), { code: 'duplicate_or_unresolved_attempt' }); assert.equal(s.posts().length, 1);
  assert.ok(!JSON.stringify(s.ledger()).includes('SECRET-DO-NOT-LOG'));
});
for (const [label, options] of [
  ['readback outage', { readbackStatus: 503 }],
  ['wrong readback author', { readback: { data: { id: '12345', author_id: '999', text: TEXT } } }],
  ['wrong readback text', { readback: { data: { id: '12345', author_id: ACCOUNT.id, text: 'wrong' } } }]
]) test(label + ' keeps real receipt without marking verified', async t => {
  const s = setup(t, options); const r = await s.publisher.run('publish'); assert.equal(r.state, 'published'); assert.equal(r.receipt.id, '12345');
  await assert.rejects(s.publisher.run('publish'), { code: 'duplicate_or_unresolved_attempt' }); assert.equal(s.posts().length, 1);
});
test('readback retry is GET only', async t => {
  const s = setup(t); await s.publisher.run('publish'); await s.publisher.run('readback'); assert.equal(s.posts().length, 1);
});
test('corrupt ledger fails closed', async t => {
  const s = setup(t); fs.writeFileSync(path.join(s.stateDir, KEY + '.json'), '{broken', { mode: 0o600 });
  await assert.rejects(s.publisher.run('publish'), { code: 'ledger_unreadable' }); assert.equal(s.calls.length, 0);
});
test('symlink ledger fails closed', async t => {
  const s = setup(t); fs.symlinkSync('/etc/passwd', path.join(s.stateDir, KEY + '.json'));
  await assert.rejects(s.publisher.run('publish'), { code: 'ledger_unreadable' }); assert.equal(s.calls.length, 0);
});
test('shared-writable state fails closed', async t => {
  const s = setup(t); fs.chmodSync(s.stateDir, 0o777);
  await assert.rejects(s.publisher.run('publish'), { code: 'state_permissions_unsafe' }); assert.equal(s.calls.length, 0);
});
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
