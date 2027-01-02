#!/usr/bin/env node
/* verify-topbar-fit-U8V2NHD.js: the shared top bar (body/topbar.js) in real Chromium.
   Signed out and with the widest signed-in state, at 320/375/430/768/1024/1280/1920:
   no two bar items overlap, none leaves the screen, each is at least 44px, and the
   drawer shows Sign Out only to a signed-in user with every row at least 44px.
   SETUP npm install --no-save puppeteer (or point PUPPETEER at its module)
   USAGE node scripts/verify-topbar-fit-U8V2NHD.js [page.html ...]   (TOPBAR_ROOT=<dir> = control)
   EXITS 0 pass, 1 fail */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const puppeteer = require(process.env.PUPPETEER || 'puppeteer');
const ROOT = path.resolve(process.env.TOPBAR_ROOT || path.join(__dirname, '..'));
const PAGES = process.argv.slice(2).length ? process.argv.slice(2) : ['stats.html', 'brain.html', 'you.html'];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml' };
let pass = 0, fail = 0;
const check = (k, name, ok, why) => { ok ? pass++ : fail++; if (!ok || process.env.VERBOSE) console.log(`  ${ok ? 'PASS' : 'FAIL'} ${k} ${name}${why ? ': ' + why : ''}`); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split('?')[0]))); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${srv.address().port}`;
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  for (const pg of PAGES) for (const w of [320, 375, 430, 768, 1024, 1280, 1920]) {
    // New storage for every viewport. No real login or external API is involved.
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    page.setDefaultTimeout(180000);
    await page.setRequestInterception(true);
    page.on('request', req => req.url().startsWith(origin + '/') ? req.continue() : req.abort());
    // The wake-word card opens on a timer after a tap. It is answered here so it cannot land mid-measurement.
    await page.evaluateOnNewDocument(() => localStorage.setItem('vint:wake_consent', 'off'));
    await page.setViewport({ width: w, height: w === 320 ? 568 : 800, isMobile: w < 720, hasTouch: w < 720 });
    await page.goto(`${origin}/${pg}`, { waitUntil: 'domcontentloaded' });
    const up = await page.waitForSelector('#topMenuPill').then(() => true, () => false);
    if (!up) { check(`${pg} ${w}`, 'top bar mounted', false); await context.close(); continue; }
    await new Promise(r => setTimeout(r, 1500));
    // The welcome sheet opens itself over some pages. Put it away as a visitor would.
    // vwg_seen means it is on a timer, so wait for it: a loaded machine opens it late.
    if (await page.evaluate(() => localStorage.getItem('vwg_seen') === '1')) await page.waitForSelector('#vwg-scrim.show', { timeout: 30000 });
    await page.evaluate(() => { const x = document.getElementById('vwg-later'); if (x) x.click(); });
    await page.waitForFunction(() => { const s = document.getElementById('vwg-scrim'); return !s || !s.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || getComputedStyle(s).pointerEvents === 'none'; }, { timeout: 5000 }).catch(() => {});
    for (const signedIn of [false, true]) {
      const k = `${pg} ${w} ${signedIn ? 'signed in, long labels' : 'signed out'}`;
      const g = await page.evaluate(signedIn => {
        if (signedIn) {
          // Drive the same reactive Shell setters as the sign-in flow.
          window.Shell.setToken('offline-test-only');
          window.Shell.setUser({ name: 'VINTACLECTIC W W', tier: 'free' });
          document.getElementById('topBrainPillLabel').textContent = 'BRAIN · RECONNECTING';
        }
        const vis = e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0; };
        const left = document.getElementById('topLeft'), clip = left && getComputedStyle(left).overflowX !== 'visible' ? left.getBoundingClientRect() : null;
        const it = [...document.querySelectorAll('#topShell [id$=Pill], #topBrand')].filter(vis).map(e => { const r = e.getBoundingClientRect(); const c = clip && left.contains(e) ? Math.min(r.right, clip.right) : r.right; return { n: e.id, l: r.left, r: c, full: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; });
        const over = []; it.forEach((a, i) => it.slice(i + 1).forEach(b => { if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5) over.push(a.n + ' x ' + b.n); }));
        // The items a visitor needs must be there and take the tap, not just avoid collisions.
        const need = ['topMenuPill', 'topAuthPill', 'topLorePill', 'topBrand'].concat(innerWidth >= 560 ? ['topBrainPill'] : []);
        const gone = need.map(id => { const e = document.getElementById(id); if (!e || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return id + ' hidden';
          const r = e.getBoundingClientRect(), hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
          return hit && e.contains(hit) ? '' : `${id} under ${hit ? hit.tagName + '#' + hit.id + '.' + hit.className + ' in #' + ((hit.parentElement || {}).id || '') : 'nothing'}`; }).filter(Boolean);
        return { gone, over, off: it.filter(a => a.l < -0.5 || a.r > innerWidth + 0.5).map(a => a.n), cut: it.filter(a => a.full > a.r + 0.5).map(a => `${a.n} cut ${Math.round(a.full - a.r)}px`), small: it.filter(a => a.w < 43.5 || a.h < 43.5).map(a => `${a.n} ${Math.round(a.w)}x${Math.round(a.h)}`) };
      }, signedIn);
      check(k, 'menu, identity, lore, home are visible and tappable', !g.gone.length, g.gone.join('; '));
      check(k, 'nothing overlaps', !g.over.length, g.over.join('; '));
      check(k, 'nothing leaves the screen', !g.off.length, g.off.join('; '));
      check(k, 'nothing is cut off', !g.cut.length, g.cut.join('; '));
      check(k, 'every item is at least 44px', !g.small.length, g.small.join('; '));
      const d = await page.evaluate(async () => {
        document.getElementById('topMenuPill').click();
        const drawer = document.getElementById('topDrawer');
        // Wait for the actual transform even when Chromium is under load.
        await Promise.all(drawer.getAnimations().filter(a => a.transitionProperty === 'transform').map(a => a.finished));
        const visible = id => {
          const e = document.getElementById(id);
          if (!e || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
          e.scrollIntoView({ block: 'center', behavior: 'instant' });
          const r = e.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.left >= -0.5 && r.right <= innerWidth + 0.5 &&
            r.top >= -0.5 && r.bottom <= innerHeight + 0.5;
        };
        const small = [...document.querySelectorAll('.drawer-link, #topDrawerClose, #drawerLoreBtn, #drawerSignOut, #drawerKickBtn')]
          .filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 43.5; }).length;
        return { x: drawer.getBoundingClientRect().left, signedIn: window.Shell.get('auth.signedIn'), name: document.getElementById('drawerName').textContent,
          open: visible('topDrawerClose'), kick: visible('drawerKickBtn'), out: visible('drawerSignOut'), small };
      });
      check(k, 'drawer shows the current identity', d.open && d.signedIn === signedIn &&
        d.name === (signedIn ? 'VINTACLECTIC W W' : 'Not signed in'), JSON.stringify(d));
      check(k, 'Sign Out and Connect Kick follow auth', d.out === signedIn && d.kick === signedIn, JSON.stringify(d));
      check(k, 'drawer rows are at least 44px', d.small === 0, `${d.small} small`);
      const closed = await page.evaluate(async () => {
        document.getElementById('topDrawerClose').click();
        const drawer = document.getElementById('topDrawer');
        await Promise.all(drawer.getAnimations().filter(a => a.transitionProperty === 'transform').map(a => a.finished));
        return drawer.getBoundingClientRect().left >= innerWidth - 0.5 &&
          getComputedStyle(document.getElementById('topDrawerOverlay')).pointerEvents === 'none';
      });
      check(k, 'close button releases the menu and overlay', closed);
    }
    // The wake-word card: whole, readable and clear of the top bar, even on a short phone.
    const wake = await page.evaluate(async () => {
      if (!window.__wakeConsent) return null;
      window.__wakeConsent.show(); await new Promise(r => setTimeout(r, 1800));
      const r = document.getElementById('vint-wake-consent').getBoundingClientRect(), bar = document.getElementById('topShell').getBoundingClientRect();
      return { l: r.left, t: r.top, r: r.right, b: r.bottom, bar: bar.bottom, wide: r.width >= Math.min(innerWidth - 29, 430) };
    });
    if (wake) check(`${pg} ${w}`, 'the wake-word card stays on screen, below the top bar, at full width', wake.l >= -0.5 && wake.r <= w + 0.5 && wake.t >= wake.bar && wake.b <= (w === 320 ? 568 : 800) && wake.wide, JSON.stringify(wake));
    await context.close();
  }
  await browser.close(); srv.close();
  console.log(`\n${pass}/${pass + fail} pass`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('HARNESS', e); process.exit(2); });
