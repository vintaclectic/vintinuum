#!/usr/bin/env node
/* verify-player-titlebar-U8V2NHD.js: the DirRM player's title bar at phone and
   desktop widths, in main and mini mode, with a long title and every button shown.
   The title must be readable, no button may leave the bar or overlap anything, and
   the bar must not overlap the controls below it.
   SETUP npm install --no-save puppeteer@23 (or set PUPPETEER to its module path)
   USAGE node scripts/verify-player-titlebar-U8V2NHD.js   (PLAYER_ROOT=<dir> = control)
   EXITS 0 pass, 1 fail */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const puppeteer = require(process.env.PUPPETEER || 'puppeteer');
const REQUIRED = ['viz', 'queue', 'size-down', 'size-up', 'theater', 'pip', 'mini', 'maximize', 'handoff', 'close'].map(id => 'btn-' + id);
// the player hides its two size buttons wherever it already fills the window (ZYZC6R6), so they
// are optional; shown, they are measured like every other button
const OPTIONAL = ['btn-size-down', 'btn-size-up'];
const ROOT = path.resolve(process.env.PLAYER_ROOT || path.join(__dirname, '..'));
let pass = 0, fail = 0;
const check = (k, name, ok, why) => { ok ? pass++ : fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${k} ${name}${why ? ': ' + why : ''}`); };
(async () => {
  const assets = new Set(['/dirrm-player.html', '/body/api_base.js', '/body/safe_area.css', '/body/dirrm-resume.js']);
  const srv = http.createServer((q, r) => {
    const name = q.url.split('?')[0];
    if (!assets.has(name)) { r.writeHead(404); return r.end(); }
    fs.readFile(path.join(ROOT, name), (e, b) => {
      if (e) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : 'text/html' });
      r.end(b);
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const [w, h] of [[320, 568], [375, 812], [430, 932], [640, 900], [768, 1024], [1280, 800], [1920, 1080]]) for (const mode of ['main', 'mini']) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, isMobile: w < 720, hasTouch: w < 720 });
    await page.setRequestInterception(true);
    page.on('request', req => req.url().startsWith(base + '/') ? req.continue() : req.abort());
    await page.goto(`${base}/dirrm-player.html`, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 900));
    const off = OPTIONAL;
    const g = await page.evaluate((mode, off) => {
      if (mode === 'mini') document.getElementById('btn-mini').click();
      document.getElementById('btn-viz').style.display = '';
      document.getElementById('media-title').textContent = 'A very long media title that keeps going well past the edge of any phone screen';
      return new Promise(done => setTimeout(() => {
        const box = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
        const hit = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;
        const titleEl = document.getElementById('media-title');
        const bar = box(document.getElementById('titlebar')), title = box(titleEl);
        // painted, not only laid out: shown, opaque text, and inside the bar
        const ink = getComputedStyle(titleEl).color, alpha = /^rgba/.test(ink) ? parseFloat(ink.split(',')[3]) : 1;
        const titleSeen = titleEl.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && alpha > 0.3 && title.h > 8 &&
          title.t >= bar.t - 0.5 && title.b <= bar.b + 0.5 && title.l >= bar.l - 0.5 && title.r <= bar.r + 0.5;
        const btn = [...document.querySelectorAll('.dirrm-titlebar-right button')].filter(e => !off.includes(e.id) || getComputedStyle(e).display !== 'none').map(e => ({
          id: e.id, ...box(e), visible: e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
        }));
        const visible = btn.filter(b => b.visible && b.w > 0 && b.h > 0).map(b => b.id);
        const bad = [];
        btn.forEach((b, i) => { if (b.l < Math.max(bar.l, 0) - 0.5 || b.r > Math.min(bar.r, innerWidth) + 0.5 || b.t < Math.max(bar.t, 0) - 0.5 || b.b > Math.min(bar.b, innerHeight) + 0.5) bad.push(b.id + ' leaves the bar'); if (hit(b, title)) bad.push(b.id + ' x title'); btn.slice(i + 1).forEach(c => { if (hit(b, c)) bad.push(b.id + ' x ' + c.id); }); });
        const ctl = document.querySelector('.dirrm-controls'), c = ctl && box(ctl);
        if (c && c.h && hit(bar, c)) bad.push('bar x controls');
        done({ titleSeen, visible, mode: document.getElementById('dirrm-player').dataset.mode, tw: Math.round(title.w), n: btn.length, min: Math.round(Math.min(...btn.map(b => b.w))), bh: Math.round(bar.h), bad });
      }, 500));
    }, mode, off);
    const k = `${w} ${mode}`;
    check(k, 'requested mode active', g.mode === mode, `got ${g.mode}`);
    const missing = REQUIRED.filter(id => !off.includes(id) && !g.visible.includes(id));
    check(k, 'all titlebar controls visible', !missing.length && g.visible.length === g.n,
      `${g.visible.length}/${g.n} visible` + (missing.length ? ', missing ' + missing.join(', ') : ''));
    check(k, 'title is visible with room to read', g.titleSeen && g.tw >= 90, `${g.tw}px, ${g.titleSeen ? 'visible' : 'NOT visible'}`);
    check(k, 'no button leaves the bar or overlaps', g.bad.length === 0, g.bad.join('; ') || `${g.n} buttons, narrowest ${g.min}px, bar ${g.bh}px`);
    await page.close();
  }
  await browser.close(); srv.close();
  console.log(`\n${pass}/${pass + fail} pass`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('HARNESS', e); process.exit(2); });
