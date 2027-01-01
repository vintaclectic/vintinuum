#!/usr/bin/env node
/* verify-player-titlebar-U8V2NHD.js: the DirRM player's title bar at phone and
   desktop widths, in main and mini mode, with a long title and every button shown.
   The title must be readable, no button may leave the bar or overlap anything, and
   the bar must not overlap the controls below it.
   USAGE node scripts/verify-player-titlebar-U8V2NHD.js   (PLAYER_ROOT=<dir> = control)
   EXITS 0 pass, 1 fail */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const puppeteer = require(process.env.PUPPETEER || '/home/vinta/vintinuum-api/node_modules/puppeteer');
const ROOT = path.resolve(process.env.PLAYER_ROOT || path.join(__dirname, '..'));
let pass = 0, fail = 0;
const check = (k, name, ok, why) => { ok ? pass++ : fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${k} ${name}${why ? ': ' + why : ''}`); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split('?')[0]))); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html' }); r.end(b); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const [w, h] of [[320, 568], [375, 812], [430, 932], [640, 900], [768, 1024], [1280, 800], [1920, 1080]]) for (const mode of ['main', 'mini']) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, isMobile: w < 720, hasTouch: w < 720 });
    await page.goto(`http://127.0.0.1:${srv.address().port}/dirrm-player.html`, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 900));
    const g = await page.evaluate(mode => {
      if (mode === 'mini') document.getElementById('btn-mini').click();
      document.getElementById('btn-viz').style.display = '';
      document.getElementById('media-title').textContent = 'A very long media title that keeps going well past the edge of any phone screen';
      return new Promise(done => setTimeout(() => {
        const box = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
        const hit = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;
        const bar = box(document.getElementById('titlebar')), title = box(document.getElementById('media-title'));
        const btn = [...document.querySelectorAll('.dirrm-titlebar-right button')].map(e => ({ id: e.id, ...box(e) })).filter(b => b.w > 0);
        const bad = [];
        btn.forEach((b, i) => { if (b.l < Math.max(bar.l, 0) - 0.5 || b.r > Math.min(bar.r, innerWidth) + 0.5 || b.b > bar.b + 0.5) bad.push(b.id + ' leaves the bar'); if (hit(b, title)) bad.push(b.id + ' x title'); btn.slice(i + 1).forEach(c => { if (hit(b, c)) bad.push(b.id + ' x ' + c.id); }); });
        const ctl = document.querySelector('.dirrm-controls'), c = ctl && box(ctl);
        if (c && c.h && hit(bar, c)) bad.push('bar x controls');
        done({ mode: document.getElementById('dirrm-player').dataset.mode, tw: Math.round(title.w), n: btn.length, min: Math.round(Math.min(...btn.map(b => b.w))), bh: Math.round(bar.h), bad });
      }, 500));
    }, mode);
    const k = `${w} ${g.mode}`;
    check(k, 'title has room to read', g.tw >= 90, `${g.tw}px`);
    check(k, 'no button leaves the bar or overlaps', g.bad.length === 0, g.bad.join('; ') || `${g.n} buttons, narrowest ${g.min}px, bar ${g.bh}px`);
    await page.close();
  }
  await browser.close(); srv.close();
  console.log(`\n${pass}/${pass + fail} pass`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('HARNESS', e); process.exit(2); });
