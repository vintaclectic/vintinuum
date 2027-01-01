#!/usr/bin/env node
/* verify-topbar-fit-U8V2NHD.js: the shared top bar (body/topbar.js) in real Chromium.
   Signed out and with the widest signed-in state, at 320/375/430/768/1024/1280/1920:
   no two bar items overlap, none leaves the screen, each is at least 44px, and the
   drawer shows Sign Out only to a signed-in user with every row at least 44px.
   USAGE node scripts/verify-topbar-fit-U8V2NHD.js [page.html ...]   (TOPBAR_ROOT=<dir> = control)
   EXITS 0 pass, 1 fail */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const puppeteer = require(process.env.PUPPETEER || '/home/vinta/vintinuum-api/node_modules/puppeteer');
const ROOT = path.resolve(process.env.TOPBAR_ROOT || path.join(__dirname, '..'));
const PAGES = process.argv.slice(2).length ? process.argv.slice(2) : ['stats.html', 'brain.html', 'you.html'];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml' };
let pass = 0, fail = 0;
const check = (k, name, ok, why) => { ok ? pass++ : fail++; if (!ok || process.env.VERBOSE) console.log(`  ${ok ? 'PASS' : 'FAIL'} ${k} ${name}${why ? ': ' + why : ''}`); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split('?')[0]))); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const pg of PAGES) for (const w of [320, 375, 430, 768, 1024, 1280, 1920]) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: 800, isMobile: w < 720, hasTouch: w < 720 });
    await page.goto(`http://127.0.0.1:${srv.address().port}/${pg}`, { waitUntil: 'domcontentloaded' });
    const up = await page.waitForSelector('#topMenuPill', { timeout: 15000 }).then(() => true, () => false);
    if (!up) { check(`${pg} ${w}`, 'top bar mounted', false); await page.close(); continue; }
    await new Promise(r => setTimeout(r, 1500));
    for (const state of ['as loaded', 'long labels']) {
      const g = await page.evaluate(state => {
        if (state === 'long labels') { const a = document.getElementById('topAuthPillLabel'), b = document.getElementById('topBrainPillLabel'); if (a) a.textContent = 'VINTACLECTIC'; if (b) b.textContent = 'BRAIN · RECONNECTING'; }
        const vis = e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0; };
        const left = document.getElementById('topLeft'), clip = left && getComputedStyle(left).overflowX !== 'visible' ? left.getBoundingClientRect() : null;
        const it = [...document.querySelectorAll('#topShell [id$=Pill], #topBrand')].filter(vis).map(e => { const r = e.getBoundingClientRect(); const c = clip && left.contains(e) ? Math.min(r.right, clip.right) : r.right; return { n: e.id, l: r.left, r: c, full: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; });
        const over = []; it.forEach((a, i) => it.slice(i + 1).forEach(b => { if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5) over.push(a.n + ' x ' + b.n); }));
        return { over, off: it.filter(a => a.l < -0.5 || a.r > innerWidth + 0.5).map(a => a.n), cut: it.filter(a => a.full > a.r + 0.5).map(a => `${a.n} cut ${Math.round(a.full - a.r)}px`), small: it.filter(a => a.w < 43.5 || a.h < 43.5).map(a => `${a.n} ${Math.round(a.w)}x${Math.round(a.h)}`) };
      }, state);
      const k = `${pg} ${w} ${state}`;
      check(k, 'nothing overlaps', !g.over.length, g.over.join('; '));
      check(k, 'nothing leaves the screen', !g.off.length, g.off.join('; '));
      check(k, 'nothing is cut off', !g.cut.length, g.cut.join('; '));
      check(k, 'every item is at least 44px', !g.small.length, g.small.join('; '));
    }
    const d = await page.evaluate(() => { document.getElementById('topMenuPill').click(); return new Promise(done => setTimeout(() => { const s = id => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none'; };
      done({ out: s('drawerSignOut'), kick: s('drawerKickBtn'), small: [...document.querySelectorAll('.drawer-link, #topDrawerClose, #drawerLoreBtn')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 43.5; }).length }); }, 700)); });
    check(`${pg} ${w}`, 'signed out: drawer hides Sign Out and Connect Kick', !d.out && !d.kick, JSON.stringify(d));
    check(`${pg} ${w}`, 'drawer rows are at least 44px', d.small === 0, `${d.small} small`);
    await page.close();
  }
  await browser.close(); srv.close();
  console.log(`\n${pass}/${pass + fail} pass`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('HARNESS', e); process.exit(2); });
