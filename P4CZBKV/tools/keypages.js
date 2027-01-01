#!/usr/bin/env node
// Photograph the key pages at phone and desktop width, and save their text, status and element positions.
// usage: node keypages.js <outdir> [path ...]
const { chromium } = require('/home/vinta/vintinuum-api/node_modules/playwright-core');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const BASE = 'http://127.0.0.1:18473';
const [out, ...only] = process.argv.slice(2);
const PAGES = only.length ? only : ['/', '/services/', '/about/', '/projects/', '/projects/page/2/', '/project/oak-staircase-lower-hall/', '/journal/', '/contact/'];
const EXE = '/home/vinta/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell';
const name = (p) => p === '/' ? 'home' : p.replace(/^\/|\/$/g, '').replace(/[^\w-]+/g, '_');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ executablePath: EXE }); const all = {};
  for (const width of [375, 1280]) {
    const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 780 : 900 }, isMobile: width < 600, hasTouch: width < 600, reducedMotion: 'reduce' });
    for (const p of PAGES) {
      const pg = await ctx.newPage(); const errors = [];
      pg.on('pageerror', (e) => errors.push(String(e))); pg.on('response', (r) => { if (r.status() >= 400 && r.url() !== BASE + p) errors.push(r.status() + ' ' + r.url()); });
      const r = await pg.goto(BASE + p, { waitUntil: 'load' });
      await pg.evaluate(() => { document.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; }); return document.fonts.ready; }); await pg.waitForLoadState('networkidle');
      await pg.evaluate(async () => {
        const visibleImages = [...document.images].filter(image => image.getClientRects().length);
        await Promise.all(visibleImages.map(image => image.decode()));
      });
      const d = await pg.evaluate(() => ({ text: document.body.innerText, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        boxes: [...document.querySelectorAll('header *,main,main *,footer,footer *')].map((e) => { const q = e.getBoundingClientRect(); return e.tagName + ':' + [q.x, q.y, q.width, q.height].map(Math.round).join(','); }) }));
      await pg.screenshot({ path: path.join(out, `${name(p)}-${width}.png`), fullPage: true });
      all[`${name(p)}-${width}`] = { status: r.status(), ...d, errors }; await pg.close();
    }
    await ctx.close();
  }
  await b.close(); fs.writeFileSync(path.join(out, 'pages.json'), JSON.stringify(all, null, 1));
  for (const [k, v] of Object.entries(all)) console.log(k.padEnd(40), v.status, 'sideways', v.sideways, v.errors.length ? v.errors.join(' | ') : '');
})().catch((e) => { console.error(e); process.exit(1); });
