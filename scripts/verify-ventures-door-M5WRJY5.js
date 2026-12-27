#!/usr/bin/env node
'use strict';
// ventures.html in a real browser against a fake brain. LIVE=1 only asks the real one for the refusal.
const fs = require('fs'), path = require('path'), http = require('http');
const pup = require(path.join(require('os').homedir(), 'vintinuum-api/node_modules/puppeteer'));
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; if (!c || process.env.VERBOSE) console.log((c ? '  ok   ' : '  FAIL ') + m); };
(async () => {
  const srv = http.createServer((q, r) => { r.setHeader('Content-Type', 'text/html'); if (q.url.endsWith('.woff2')) { r.setHeader('Content-Type', 'font/woff2'); return r.end(fs.readFileSync(path.join(__dirname, '..', q.url))); } r.end(q.url === '/ventures.html' ? fs.readFileSync(path.join(__dirname, '../ventures.html')) : ''); }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r)); const at = `http://127.0.0.1:${srv.address().port}/ventures.html`;
  const b = await pup.launch({ headless: true, args: ['--no-sandbox'] });
  const visit = async (store, evil) => {
    const c = await b.createBrowserContext(), g = await c.newPage(), hits = []; let went = '';
    await g.setRequestInterception(true);
    g.on('request', (q) => { const u = q.url(), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
      if (!u.startsWith('https://')) return q.continue();
      if (q.method() === 'OPTIONS') return q.respond({ status: 204, headers: H });
      if (/ventures#|ventures$|evil/.test(u)) { went = u; return q.respond({ status: 200, contentType: 'text/html', body: 'desk' }); }
      hits.push(u); const j = (s, o) => q.respond({ status: s, headers: H, body: JSON.stringify(o) });
      if (/link$/.test(u)) return q.headers().authorization === 'Bearer owner' ? j(200, { ok: true, url: evil || 'https://api.vintaclectic.com/api/owner/world/ventures#k=K' }) : j(403, { error: 'owner only' });
      if (/refresh$/.test(u)) return j(200, { accessToken: 'owner', refreshToken: 'r2' });
      if (/login$/.test(u)) { const d = JSON.parse(q.postData()); return d.password === 'right' ? j(200, { accessToken: 'owner', refreshToken: 'r' }) : d.password === 'guest' ? j(200, { accessToken: 'guest' }) : j(401, { error: 'Invalid credentials' }); }
      q.abort(); });
    await g.evaluateOnNewDocument((s) => { if (location.protocol === 'http:') for (const k in s) localStorage.setItem(k, s[k]); }, store);
    await g.goto(at); await new Promise((r) => setTimeout(r, 600)); return { g, hits, url: () => g.url(), went: () => went };
  };
  const text = (x) => x.g.evaluate(() => document.body.innerText);
  const login = async (x, p) => { await x.g.evaluate((p) => { document.getElementById('email').value = 'a@b.co'; document.getElementById('pw').value = p; document.getElementById('go').click(); }, p); await new Promise((r) => setTimeout(r, 600)); };
  let x = await visit({ vint_access_token: 'owner' }); ok(/ventures#k=K$/.test(x.url()), 'signed in already: straight to the desk');
  x = await visit({ vint_access_token: 'old', vint_refresh_token: 'r' }); ok(/#k=K$/.test(x.url()), 'an old sign-in is renewed by itself');
  x = await visit({ vint_access_token: 'owner' }, 'https://evil.example/ventures'); ok(!x.went(), 'it only ever goes to the brain');
  x = await visit({}); ok(/Only the owner/.test(await text(x)) && x.hits.length === 0, 'a stranger sees a sign-in and nothing else');
  await login(x, 'wrong'); ok(/Invalid credentials/.test(await text(x)), 'a wrong password says so');
  await login(x, 'guest'); ok(/not the owner/.test(await text(x)) && await x.g.evaluate(() => !localStorage.getItem('vint_access_token')), 'another account is turned away and not kept');
  for (const w of [320, 375, 768, 1280, 1920]) { await x.g.setViewport({ width: w, height: 700 });
    ok(await x.g.evaluate(() => { const r = [...document.querySelectorAll('.lantern,h1,p,label,button')].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect()); return document.documentElement.scrollWidth <= innerWidth && r.every((a, i) => r.slice(i + 1).every((c) => a.bottom <= c.top + 1)); }), w + 'px: nothing touches'); }
  ok(await x.g.evaluate(() => [...document.fonts].every((f) => f.status === 'loaded')), 'its typefaces load');
  if (process.env.SHOTS) for (const w of [375, 1280]) { await x.g.setViewport({ width: w, height: 800 }); await x.g.screenshot({ path: path.join(process.env.SHOTS, `door-${w}.png`) }); }
  await login(x, 'right'); ok(/#k=K$/.test(x.url()), 'the owner signs in and is there');
  await b.close(); srv.close(); console.log(`${pass}/${pass + fail} pass`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
