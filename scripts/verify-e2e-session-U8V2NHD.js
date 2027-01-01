#!/usr/bin/env node
/* verify-e2e-session-U8V2NHD.js: the test sign-in helper never leaks or accepts the wrong session.
   Runs offline: the vault and the network are stand-ins, so no credential is read.
   USAGE node scripts/verify-e2e-session-U8V2NHD.js   EXITS 0 pass, 1 fail */
'use strict';
const cp = require('child_process'), path = require('path');
const FILE = path.resolve(process.env.E2E_SESSION_FILE || path.join(__dirname, 'e2e-session.js'));
let pass = 0, fail = 0;
const check = (name, ok, why) => { ok ? pass++ : fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${name}${why ? ': ' + why : ''}`); };
const jwt = c => 'x.' + Buffer.from(JSON.stringify(c)).toString('base64url') + '.x';
let writes, sent, reply;
cp.execFileSync = (_, a) => { if (a[0] === 'set') { writes.push(a[1]); return Buffer.from(''); } return Buffer.from(a[1].endsWith(':password') ? 'CANARY' : a[1].endsWith(':refresh') ? '' : 'dummy'); };
global.fetch = async (url, o) => { sent.push({ url: String(url), redirect: o.redirect }); const r = reply(o); return { status: r.status, json: async () => r.body }; };
delete process.env.VINT_API;
const { getSession, seedPage } = require(FILE);
const run = async (opts, r) => { writes = []; sent = []; reply = r; try { return { s: await getSession(opts) }; } catch (e) { return { err: e.message }; } };
const as = c => () => ({ status: 200, body: { accessToken: jwt(c), refreshToken: 'r' } });

(async () => {
  const good = { sub: 85, tier: 'free', exp: Math.floor(Date.now() / 1000) + 300 };
  for (const api of ['http://untrusted.invalid', 'https://api.vintaclectic.com.evil.test', 'https://api.vintaclectic.com@evil.test', 'http://api.vintaclectic.com', 'https://localhost.evil.test', 'nonsense', 'http://localhost:8767', 'http://127.0.0.1:8767', 'blob:https://api.vintaclectic.com/test']) {
    const r = await run({ api }, as(good)); check('sends nothing to ' + api, !!r.err && !sent.length, r.err);
  }
  for (const api of [undefined, 'https://api.vintaclectic.com/']) {
    const r = await run({ api }, as(good)); check('works with ' + (api || 'the default'), !!r.s && writes.length === 2 && sent.length === 1 && sent[0].redirect === 'error', r.err);
  }
  for (const [n, c] of [['the owner', { sub: 1, tier: 'owner' }], ['another user', { sub: 99, tier: 'free' }], ['user 85 as owner', { sub: 85, tier: 'owner' }], ['user 85 as admin', { sub: 85, tier: 'admin' }], ['no user', {}], ['expired', { ...good, exp: 1 }], ['premium', { ...good, tier: 'estate' }], ['array user', { ...good, sub: [85] }]]) {
    const r = await run({}, as(c)); check(`refuses ${n} and saves nothing`, !!r.err && !writes.length, `${r.err} writes=${writes.length}`);
  }
  for (const extra of [{ refreshToken: '' }, { user: { id: 1, tier: 'owner' } }]) {
    const r = await run({}, () => ({ status: 200, body: { ...as(good)().body, ...extra } }));
    check('incomplete or conflicting session never stored', !!r.err && !writes.length);
  }
  const echo = await run({}, o => ({ status: 401, body: { error: JSON.parse(o.body).password } }));
  check('a failed login never repeats what the server said', !!echo.err && !echo.err.includes('CANARY'), echo.err);
  for (const [origin, want] of [['https://vintinuum.com', 6], ['https://www.vintinuum.com', 0], ['http://localhost:8080', 0], ['http://127.0.0.1:41000', 0], ['https://untrusted.invalid', 0], ['https://vintinuum.com.evil.test', 0], ['http://vintinuum.com', 0], ['null', 0]]) {
    let n = 0; global.location = { origin }; global.localStorage = { setItem: () => n++ };
    await seedPage({ evaluateOnNewDocument: (f, ...a) => f(...a) }, { accessToken: 'a', refreshToken: 'r' });
    check(`page ${origin} gets ${want ? 'the tokens' : 'nothing'}`, n === want, String(n));
  }
  let frames = 0;
  global.location = { origin: 'https://vintinuum.com' }; global.top = {}; global.self = {};
  global.localStorage = { setItem: () => frames++ };
  await seedPage({ evaluateOnNewDocument: (f, ...a) => f(...a) }, { accessToken: 'a', refreshToken: 'r' });
  check('frame receives no session', frames === 0);
  console.log(`\n${pass}/${pass + fail} pass`); process.exit(fail ? 1 : 0);
})();
