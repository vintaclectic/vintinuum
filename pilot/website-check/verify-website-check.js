#!/usr/bin/env node
'use strict';
// Proves the page, the form and the intake on a throwaway store. Sends nothing outside this machine.
//   node verify-website-check.js [--shots]     needs puppeteer (looked up here, then in ~/vintinuum-api)
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync, spawnSync } = require('child_process');
const { siteUrl, email, list, remove, isOn, DEFAULT_STORE } = require('./lib/intake');
const { version, terms } = require('./lib/agreement'), { build } = require('./build-page'), { createServer, HOME } = require('./server');
const D = __dirname, ROOT = path.resolve(D, '../..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'website-check-'));
let pass = 0, fail = 0, seq = 0;
const ok = (c, name, extra = '') => { c ? pass++ : fail++; if (!c || process.env.VERBOSE) console.log(`${c ? 'ok  ' : 'FAIL'} ${name}${c ? '' : ' ' + extra}`); };
const good = (o = {}) => ({ business: 'Example Web Studio', site: 'www.studio-check.com', email: 'sam@studio-check.com', worry: 'Old links.\nSlow on phones.', consent: true, agreement: version(), ...o });
const start = async opts => { const store = path.join(TMP, `s${++seq}`, 'requests.jsonl'), s = createServer({ store, ...opts }); await new Promise(r => s.listen(0, '127.0.0.1', r)); return { s, store, base: `http://127.0.0.1:${s.address().port}`, stop: () => new Promise(r => { s.closeAllConnections(); s.close(r); }) }; };
const post = async (base, b, type = 'application/json') => { const r = await fetch(base + '/api/website-check/apply', { method: 'POST', headers: { 'content-type': type }, body: typeof b === 'string' ? b : JSON.stringify(b) }); return { code: r.status, head: r.headers, j: await r.json() }; };

async function intake() {
  ok(!isOn({}) && !isOn({ WEBSITE_CHECK_INTAKE: '1' }) && !isOn({ WEBSITE_CHECK_INTAKE: 'off' }) && isOn({ WEBSITE_CHECK_INTAKE: 'on' }), 'only the exact value "on" opens the form');
  ok(path.relative(ROOT, DEFAULT_STORE).startsWith('..'), 'the default store is outside the repo');
  const off = await start();
  ok((await (await fetch(off.base + '/api/website-check/status')).json()).open === false, 'closed by default');
  ok((await post(off.base, good())).code === 503 && !fs.existsSync(off.store), 'while closed a good request is refused and nothing is written');
  await off.stop();

  const on = await start({ enabled: true, limit: 1000 });
  let r = await post(on.base, good());
  const row = list(on.store)[0];
  ok(r.code === 201 && /^WC-[0-9A-F]{8}$/.test(r.j.ref) && row.ref === r.j.ref, 'a good request is saved and gets a number', JSON.stringify(r.j));
  ok(row.business === 'Example Web Studio' && row.site === 'https://www.studio-check.com/' && row.email === 'sam@studio-check.com' && row.worry === 'Old links.\nSlow on phones.' && row.consent.given && row.consent.agreement === version(), 'every answer and the agreement version are stored', JSON.stringify(row));
  ok(!/127\.0\.0\.1|"ip"/.test(fs.readFileSync(on.store, 'utf8')), 'no IP address is stored');
  ok((fs.statSync(on.store).mode & 0o777) === 0o600 && (fs.statSync(path.dirname(on.store)).mode & 0o777) === 0o700, 'only the owner can read the store');
  ok((await post(on.base, good())).j.ref === r.j.ref && list(on.store).length === 1, 'sending the same request twice keeps one copy');
  const bad = { business: ['', 'x', 'a'.repeat(121), 'a\u0000b', 'a‮b', 7, null, ['ab']], site: ['', 'nope', 'localhost', 'http://127.0.0.1', '0x7f.1', 'http://[::1]/', 'http://169.254.169.254/', 'ftp://site.com', 'javascript:alert(1)', 'https://u:p@site.com', 'site.com:8080', 'my.internal', 'a b.com', 'https://' + 'a'.repeat(300) + '.com', {}], email: ['', 'sam', 'sam@', '@site.com', 'sam@site', 'a@b.com,c@d.com', 'a b@site.com', 'sam@site.com\nBcc: x@y.com', 'a..b@site.com', 'a'.repeat(65) + '@site.com', 9], worry: ['', '  ', 'x'.repeat(1501), 'bad\u0007bell', 5], consent: [false, 'true', 1, undefined] };
  for (const [k, vals] of Object.entries(bad)) for (const v of vals) { r = await post(on.base, good({ [k]: v })); ok(r.code === 400 && r.j.fields && Object.keys(r.j.fields).join() === k, `refuses ${k} ${JSON.stringify(v)?.slice(0, 40)}`, `${r.code} ${JSON.stringify(r.j)}`); }
  r = await post(on.base, {}); ok(r.code === 400 && Object.keys(r.j.fields).length === 5, 'an empty form names all five fields');
  ok((await post(on.base, good({ agreement: 'old' }))).code === 409, 'consent to an older agreement is refused');
  ok((await post(on.base, good({ extra: 'spam' }))).code === 400, 'the hidden field catches form-filling programs');
  for (const b of ['{', '[]', 'null', '"x"']) ok((await post(on.base, b)).code === 400, `refuses the body ${b}`);
  ok((await post(on.base, 'business=x', 'application/x-www-form-urlencoded')).code === 415, 'refuses anything but JSON');
  ok((await post(on.base, good({ more: 'x'.repeat(9000) }))).code === 413, 'refuses a request over 8 KB');
  ok((await fetch(on.base + '/api/website-check/apply')).status === 405 && (await fetch(on.base + '/api/website-check/requests')).status === 404, 'there is no way to read requests over the web');
  ok(list(on.store).length === 1, 'none of the bad requests reached the store', String(list(on.store).length));
  ok(siteUrl('HTTPS://Site.com/a?token=s#x') === 'https://site.com/a' && siteUrl('bücher.de') === 'https://xn--bcher-kva.de/' && email(' Sam.O+x@site.co.uk ') === 'Sam.O+x@site.co.uk', 'ordinary addresses pass, and private tokens in a link are dropped');
  const evil = await post(on.base, good({ business: '{"ref":"WC-FAKE"}\n<script>' }));
  ok(evil.code === 201 && list(on.store).length === 2 && list(on.store)[1].ref === evil.j.ref, 'text that looks like a record stays plain text on one line');
  const tool = (...a) => spawnSync(process.execPath, [path.join(D, 'requests.js'), ...a], { env: { ...process.env, WEBSITE_CHECK_STORE: on.store }, encoding: 'utf8' });
  ok(tool('delete', evil.j.ref).status === 0 && list(on.store).length === 1 && !remove('WC-NOPE', on.store) && tool().stdout.includes('1 request in'), 'a request can be listed and deleted');
  await on.stop();

  let clock = 0; const lim = await start({ enabled: true, limit: 3, now: () => clock });
  const codes = []; for (let i = 0; i < 4; i++) { r = await post(lim.base, good({ worry: 'try ' + i })); codes.push(r.code); }
  ok(codes.join() === '201,201,201,429' && Number(r.head.get('retry-after')) === 900 && list(lim.store).length === 3, 'the fourth try is slowed down', codes.join());
  clock = 900e3; ok((await post(lim.base, good({ worry: 'later' }))).code === 201, 'and allowed again after 15 minutes');
  await lim.stop();
  const full = await start({ enabled: true }); fs.mkdirSync(path.dirname(full.store)); fs.writeFileSync(full.store, '{"ref":"x"}\n'.repeat(500));
  ok((await post(full.base, good())).code === 503 && list(full.store).length === 500, 'a full store refuses instead of growing'); await full.stop();
  fs.writeFileSync(path.join(TMP, 'wall'), ''); const log = console.error; console.error = () => {};
  const broke = await start({ enabled: true, store: path.join(TMP, 'wall', 'r.jsonl') }); r = await post(broke.base, good()); console.error = log;
  ok(r.code === 503 && !r.j.ref, 'if it cannot save, it never says it did'); await broke.stop();
}

function words() {
  const html = fs.readFileSync(path.join(D, 'index.html'), 'utf8');
  ok(html === build(), 'index.html is what the builder makes today');
  ok(html.includes(`data-agreement="${version()}"`), 'the page carries the current agreement version');
  const text = html.slice(html.indexOf('<div class="terms">')).replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, '');
  const source = terms().replace(/^(## |- |> ?)/gm, '').replace(/\*/g, '').replace(/\s+/g, '');
  ok(text.startsWith(source), 'the agreement on the page is the partner agreement word for word');
  ok(!/RESERVED|DRAFT TEMPLATE|3ETEXVG|JBWN3K5|Lord Vinta/.test(html), 'no internal notes on the page');
  const packet = fs.readFileSync(path.join(ROOT, 'JBWN3K5-pilot-packet.md'), 'utf8'), prices = [...new Set(html.match(/\$\d+/g))].sort();
  ok(prices.join() === '$0,$49,$99' && packet.includes('**$49 / mo**') && packet.includes('**$99 / mo**'), 'the only prices are the approved $99 and $49, and $0 for the trial', prices.join());
  ok(!/<script(?! src="page\.js")|https?:\/\/(?!api\.vintaclectic\.com|www\.w3\.org)/.test(html), 'no outside scripts, trackers or links');
  ok(!/localStorage|cookie|sendBeacon|analytics/i.test(fs.readFileSync(path.join(D, 'page.js'), 'utf8')), 'the script keeps nothing and tracks nobody');
  ok(/noindex/.test(html), 'search engines are told not to list it');
  let live = ''; try { live = execFileSync('git', ['ls-tree', '-r', 'origin/main', '--name-only', 'pilot/website-check'], { cwd: ROOT, encoding: 'utf8' }); } catch (e) { live = e.message; }
  ok(live === '', 'main does not have this page', live);
}

// Runs in the page. Any two things sharing pixels, and anything outside the page or its own box.
function collisions() {
  const out = [], boxes = [], w = document.documentElement.clientWidth, seen = e => e.checkVisibility({ visibilityProperty: true });
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const el = n.parentElement; if (!n.data.trim() || /^(SCRIPT|NOSCRIPT|TEXTAREA)$/.test(el.tagName) || !seen(el)) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    for (const q of r.getClientRects()) if (q.width > 1 && q.height > 1) { const t = q.height * 0.2; boxes.push({ el, n, l: q.left, r: q.right, t: q.top + t, b: q.bottom - t, s: n.data.trim().slice(0, 40) }); }
  }
  for (const s of document.querySelectorAll('.eye,img,input,textarea,.btn')) if (seen(s)) { const q = s.getBoundingClientRect(); boxes.push({ el: s, n: s, solid: true, l: q.left, r: q.right, t: q.top, b: q.bottom, s: s.id || s.tagName }); }
  if (document.documentElement.scrollWidth > w) out.push(`page scrolls sideways ${document.documentElement.scrollWidth}>${w}`);
  boxes.sort((a, b) => a.t - b.t);
  boxes.forEach((a, i) => {
    if (a.l < -0.5 || a.r > w + 0.5) out.push(`off the page: ${a.s}`);
    for (let p = a.solid ? a.el.parentElement : a.el; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).display === 'inline' || p.closest('svg')) continue;
      const q = p.getBoundingClientRect(); if (a.l < q.left - 1 || a.r > q.right + 1 || a.t < q.top - 1 || a.b > q.bottom + 1) { out.push(`outside its box <${p.className || p.tagName}>: ${a.s}`); break; }
    }
    for (let j = i + 1; j < boxes.length && boxes[j].t < a.b; j++) {
      const b = boxes[j]; if (a.n === b.n || (a.solid && a.el.contains(b.el)) || (b.solid && b.el.contains(a.el))) continue;
      if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1) out.push(`"${a.s}" touches "${b.s}"`);
    }
  });
  const blocks = [...document.querySelectorAll('.top>*,.hero>*,.pitch>*,.sheet>*,.score>*,.todo li>*,.part>*,.looks>*,.weeks>*,.plans>*,.split>*,.gold .in>*,.why>*,.f,.f>*,.tick,.tick>*,fieldset>*,.sent>*,main>*,.terms>*')].filter(seen).map(e => [e, e.getBoundingClientRect()]);
  blocks.forEach(([e, a], i) => blocks.slice(i + 1).forEach(([f, b]) => { if (e.contains(f) || f.contains(e)) return; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`block ${e.className || e.tagName} touches ${f.className || f.tagName}`); }));
  for (const e of document.querySelectorAll('.btn,input:not([type=checkbox]),textarea,summary,.top a')) if (seen(e) && e.getBoundingClientRect().height < 44) out.push(`too small to tap: ${e.id || e.tagName}`);
  return [...new Set(out)];
}
// Contrast of every piece of text against the nearest solid colour behind it.
function contrast() {
  const rgb = c => (c.match(/[\d.]+/g) || []).map(Number), lum = c => { const [r, g, b] = c.slice(0, 3).map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, out = new Set();
  for (const e of document.querySelectorAll('body *')) {
    if (!e.checkVisibility() || e.closest('svg') || !([...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()))) continue;
    let p = e; while (p && (rgb(getComputedStyle(p).backgroundColor)[3] === 0)) p = p.parentElement;
    const a = lum(rgb(getComputedStyle(e).color)), b = lum(rgb(getComputedStyle(p || document.body).backgroundColor)), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (k < 4.5) out.add(`${k.toFixed(1)} ${e.textContent.trim().slice(0, 30)}`);
  }
  return [...out];
}

async function screens() {
  let pp; try { pp = require('puppeteer'); } catch { pp = require(path.join(os.homedir(), 'vintinuum-api/node_modules/puppeteer')); }
  const br = await pp.launch({ headless: true, args: ['--no-sandbox'] }), on = await start({ enabled: true, limit: 1000 }), off = await start();
  try {
    const pg = await br.newPage(), asked = new Set(), errors = [];
    await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    pg.on('request', r => { const u = new URL(r.url()); if (u.hostname !== '127.0.0.1') asked.add(r.url()); }); pg.on('pageerror', e => errors.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/status of (400|503)/.test(m.text())) errors.push(m.text()); });
    const go = async b => { await pg.goto('about:blank'); await pg.goto(b + HOME, { waitUntil: 'networkidle0' }); await pg.evaluate(() => document.fonts.ready); };
    const fill = o => pg.evaluate(v => { for (const [k, x] of Object.entries(v)) { const e = document.getElementById(k); k === 'consent' ? (e.checked = x) : (e.value = x); } }, o);
    const send = async () => { await pg.click('#send'); await pg.waitForFunction(() => document.getElementById('send').textContent !== 'Sending' && (!document.getElementById('sent').hidden || document.getElementById('note').textContent)); };
    const look = async (name, w) => { const hits = await pg.evaluate(collisions); ok(!hits.length, `${name} at ${w}: nothing touches`, hits.slice(0, 5).join(' | ')); if (w === 375 || w === 1280) { const c = await pg.evaluate(contrast); ok(!c.length, `${name} at ${w}: text is easy to read`, c.join(' | ')); } if (process.argv.includes('--shots')) { const at = { path: path.join(D, 'screenshots', `${name}-${w}.png`) }; name === 'page' ? await pg.screenshot({ ...at, fullPage: true }) : await (await pg.$(name === 'agreement' ? '#agreement' : '#apply')).screenshot(at); } };
    const long = { business: 'W'.repeat(120), site: 'nope-' + 'x'.repeat(290), email: 'y'.repeat(200), worry: 'Q'.repeat(1500), consent: false };
    for (const w of [320, 375, 768, 1280, 1920]) {
      await pg.setViewport({ width: w, height: 900 });
      await go(off.base);
      ok(await pg.evaluate(() => document.getElementById('fields').disabled && /not open yet/.test(document.getElementById('note').textContent)), `at ${w} the closed form says so and cannot be sent`);
      await look('closed', w);
      await go(on.base); ok(await pg.evaluate(() => !document.getElementById('fields').disabled), `at ${w} the form opens when the server is on`);
      await look('page', w);
      await send(); ok(await pg.evaluate(() => [...document.querySelectorAll('.err')].every(e => !e.hidden && e.textContent) && document.activeElement.id === 'business'), `at ${w} an empty form names every gap`);
      await look('errors', w);
      await fill({ ...long, consent: true }); await send(); ok(await pg.evaluate(() => !document.getElementById('site-error').hidden && !document.getElementById('email-error').hidden && document.getElementById('worry-error').hidden && document.getElementById('sent').hidden), `at ${w} the server's answers land on the right fields`);
      await look('long-answers', w);
      await pg.evaluate(() => document.querySelector('.tick a').click()); ok(await pg.evaluate(() => document.getElementById('terms').open), `at ${w} the consent link opens the agreement`);
      await look('agreement', w);
      const mail = 'a'.repeat(60) + w + '@' + 'very-long-name-'.repeat(3) + 'studio.com', n = list(on.store).length;
      await fill({ business: `Studio ${w}`, site: 'studio-check.com', email: mail, worry: 'Links.', consent: true }); await send();
      const rows = list(on.store); ok(rows.length === n + 1 && rows.at(-1).email === mail && await pg.evaluate(r => !document.getElementById('sent').hidden && document.getElementById('sent-ref').textContent === r, rows.at(-1).ref), `at ${w} a filled form is saved and shows its number`);
      await pg.evaluate(() => document.getElementById('sent').scrollIntoView({ block: 'center' })); await look('sent', w);
    }
    ok(!asked.size, 'the page asks no other computer for anything', [...asked].join()); ok(!errors.length, 'no script errors', errors.join(' | '));
    await pg.setContent('<body style="margin:0"><div>First line of text</div><div style="margin-top:-18px">Second line of text</div></body>'); ok((await pg.evaluate(collisions)).length > 0, 'control: the collision check catches overlapping text');
    await pg.setContent('<body style="margin:0"><p>Words</p><input style="margin-top:-30px"></body>'); ok((await pg.evaluate(collisions)).length > 0, 'control: it catches a field over text');
    await pg.setContent('<body style="background:#fff"><p style="color:#bbb">Faint</p></body>'); ok((await pg.evaluate(contrast)).length > 0, 'control: the reading check catches faint text');
  } finally { await br.close(); await on.stop(); await off.stop(); }
}
(async () => { await intake(); words(); await screens(); fs.rmSync(TMP, { recursive: true }); console.log(`${pass}/${pass + fail} pass`); process.exit(fail ? 1 : 0); })().catch(e => { console.error(e); process.exit(1); });
