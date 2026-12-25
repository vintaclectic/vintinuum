#!/usr/bin/env node
'use strict';
// Drives the owner's vault tab in world.html in a real browser, brain stubbed.
// node scripts/verify-world-vault-EAAGZ6K.js [view.json]   SHOTS=dir for screenshots
const http = require('http'), fs = require('fs'), path = require('path');
const pup = require(process.env.PUPPETEER || '/home/vinta/vintinuum-api/node_modules/puppeteer-core');
const root = path.join(__dirname, '..');
const chrome = process.env.CHROME || (() => { const d = require('os').homedir() + '/.cache/ms-playwright'; const c = fs.readdirSync(d).find((x) => /^chromium-\d/.test(x)); return ['chrome-linux', 'chrome-linux64'].map((x) => path.join(d, c, x, 'chrome')).find(fs.existsSync); })();
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
const long = 'Averyveryverylongunbrokenwordthatkeepsgoing'.repeat(4);
const idea = (name, x = '') => ({ name, one_line: 'Pays people to chase late invoices ' + x, problem: 'Freelancers wait months', how_it_works: ['one ' + x, 'two', 'three'], who_pays: 'studios', how_others_profit: 'chasers keep a share', why_hard_to_copy: 'history', weakest_assumption: 'clients answer', at: 1798187722,
  evidence: [{ agent: 'citizen_wren', source: 'github', title: 'a/b ' + x, url: 'https://github.com/a/b' }, { agent: 'helios-design', source: 'x', title: '<img src=x onerror=window.__xss=1>', url: 'javascript:window.__xss=1' }] });
const round = (o) => ({ id: 1, started_at: 1798187722, status: 'grew', agents: 41, finds: 33, proposals: [{ name: 'A', one_line: 'b', score: 70, won: true }, { refused: 'repeats what we have' }], questions: [], ...o });
const base = { ok: true, paused: false, enabled: true, running: false, every_hours: 6, model: 'qwen2.5:3b', locked: false, current: null, retired: [], rounds: [], finds: [] };
const VIEWS = {
  empty: base,
  normal: process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2])) : { ...base, current: { id: 1, system: idea('Tallyhand'), parts: [idea('Night Porter')] }, rounds: [round()], finds: [{ agent: 'yuna', source: 'arxiv', query: 'late fees', title: 't', url: 'https://arxiv.org/abs/1' }] },
  long: { ...base, paused: true, current: { id: 1, system: idea(long, long), parts: [idea(long, long)] }, rounds: [round({ proposals: [{ name: long, one_line: long, score: 1 }] })], finds: [{ agent: long, source: 'arxiv', query: long, title: long, url: 'https://a.b/' }], retired: [{ name: long, one_line: long }] },
  locked: { ...base, locked: true, rounds: [round({ status: 'failed', proposals: [] })] },
};
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
  const b = await pup.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await b.newPage(); page.setDefaultTimeout(60000);
  let view = VIEWS.normal, calls = [], status = 200;
  const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await page.setRequestInterception(true);
  page.on('request', (q) => {
    const u = q.url(); if (u.startsWith('http://127.0.0.1:' + srv.address().port)) { if (!/\/api\//.test(u)) return q.continue(); } else if (/^(data|blob):/.test(u)) return q.continue();
    if (q.method() === 'OPTIONS') return q.respond({ status: 204, headers: H });
    const j = (s, o) => q.respond({ status: s, headers: H, contentType: 'application/json', body: JSON.stringify(o) });
    if (/owner\/verify-key/.test(u)) return j(200, { ok: q.headers()['x-master-key'] === 'K', prefix: 'a', suffix: 'b', length: 1 });
    if (/owner\/world\/vault/.test(u)) { calls.push({ m: q.method(), k: q.headers()['x-master-key'], b: q.postData(), u }); return j(status, status === 200 ? (q.method() === 'GET' ? view : { ok: true }) : { error: 'owner only' }); }
    return j(503, {});
  });
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(`http://127.0.0.1:${srv.address().port}/world.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.VintOwnerAdmin && window.DirverseHUD');
  await new Promise((r) => setTimeout(r, 3000));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const text = () => page.$eval('#oaSheet', (e) => e.innerText);

  await page.evaluate(() => VintOwnerAdmin.open()); await wait(300);
  ok(/Unlock panel/.test(await text()) && !calls.length, 'without the key there is a gate and the vault is never asked for');
  await page.evaluate(() => { document.querySelector('#oaSheet [name=key]').value = 'half'; VintOwnerAdmin.log('x', 'a world event'); });
  ok(await page.$eval('#oaSheet [name=key]', (e) => e.value) === 'half', 'a world event no longer wipes a half-typed key');
  await page.evaluate(() => { const f = document.querySelector('#oaSheet form'); f.elements.user.value = 'vinta'; f.elements.key.value = 'K'; f.requestSubmit(); }); await wait(800);
  let t = await text();
  ok(calls.length >= 1 && calls.every((c) => c.k === 'K' && !/key=/.test(c.u)), 'the vault is read with the key in a header, not the address');
  ok(t.includes((VIEWS.normal.current || {}).system.name) && /Who pays/.test(t) && /How others profit/.test(t), 'the system is shown');
  ok(!(await page.evaluate(() => window.__xss)) && !(await page.$('#oaSheet a[href^="javascript"]')), 'hostile titles and links stay text');
  ok(!(await page.evaluate((n) => JSON.stringify({ ...localStorage, ...sessionStorage }).includes(n), VIEWS.normal.current.system.name)), 'the invention is not written to browser storage');
  await page.evaluate(() => { document.querySelector('#oaSheet .oa-pane').scrollTop = 90; VintOwnerAdmin.log('x', 'a world event'); });
  ok(await page.$eval('#oaSheet .oa-pane', (e) => e.scrollTop) === 90, 'a world event does not throw the reader back to the top');

  const click = (a) => page.evaluate((x) => document.querySelector(`[data-oa-vault=${x}]`).click(), a);
  calls = []; await click('retire'); ok(!calls.length && /Retire it and start/.test(await text()), 'retiring asks first');
  await click('retire'); await wait(500); ok(calls.some((c) => c.m === 'POST' && JSON.parse(c.b).action === 'retire' && JSON.parse(c.b).id), 'then retires that system');
  calls = []; view = { ...VIEWS.normal, running: true }; await click('send'); await wait(500);
  ok(calls[0].b === '{"action":"send"}' && /has left/.test(await text()) && !(await page.$('[data-oa-vault=send]')), 'an expedition can be sent, and not twice');
  view = VIEWS.normal; status = 403; await page.evaluate(() => document.querySelector('[data-oa-tab=vault]').click()); await wait(500);
  ok(/did not open: owner only/.test(await text()), 'a refusal is shown in words'); status = 200;

  for (const [name, v] of Object.entries(VIEWS)) for (const w of [320, 375, 768, 1280, 1920]) {
    view = v; await page.setViewport({ width: w, height: w < 700 ? 700 : 900 });
    await page.evaluate(() => document.querySelector('[data-oa-tab=vault]').click()); await wait(500);
    await page.evaluate(() => document.querySelectorAll('#oaSheet details').forEach((d) => { d.open = true; })); await wait(100);
    const bad = await page.evaluate(() => {
      const out = [], sh = document.getElementById('oaSheet').getBoundingClientRect(), pane = document.querySelector('#oaSheet .oa-pane'), pr = pane.getBoundingClientRect();
      if (sh.left < 0 || sh.right > innerWidth + 1) out.push('sheet leaves the screen');
      if (pane.scrollWidth > pane.clientWidth + 1) out.push('pane scrolls sideways');
      pane.querySelectorAll('.oa-vault *').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && (r.right > pr.right + 1 || r.left < pr.left - 1)) out.push('spills: ' + e.tagName); });
      const groups = [document.querySelector('#oaSheet .oa-wrap'), document.querySelector('.oa-vault'), ...document.querySelectorAll('.oa-vault dl,.oa-vault ul,.oa-vault ol,.oa-vault .oa-actions,.oa-vault details')];
      groups.forEach((g) => { const k = [...g.children].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height); k.forEach((a, i) => k.slice(i + 1).forEach((c) => { if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1) out.push('overlap in ' + g.className + g.tagName); })); });
      return [...new Set(out)];
    });
    ok(!bad.length, `${name} at ${w}: nothing touches${bad.length ? ' ' + bad.join('; ') : ''}`);
    if (process.env.SHOTS) { await page.evaluate(() => document.querySelectorAll('#oaSheet details').forEach((d) => { d.open = false; })); await page.screenshot({ path: `${process.env.SHOTS}/${name}-${w}.png` }); }
  }
  await b.close(); srv.close(); console.log(`\n${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
