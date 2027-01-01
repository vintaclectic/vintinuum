'use strict';
/**
 * Open each candidate's home page once, as a visitor with a desktop and then a phone
 * screen would, and note only what can be seen. Then open its care plan page if the
 * home page links to one. Fresh browser with no sign-ins, nothing clicked or typed,
 * every request that is not a read is dropped, robots.txt obeyed.
 *
 *   [PLAYWRIGHT=/path/to/playwright-core] [CHROME=/path/to/chrome] node look.js <outDir> <homeUrl> [...]
 */
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');
const { Fetcher } = require('../site-check/lib/fetcher');

const inPage = () => {
  const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 30 && r.height > 30 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const imgs = [...document.images].filter(seen);
  const w = document.documentElement.clientWidth;
  return {
    title: document.title, w, scrollW: document.documentElement.scrollWidth,
    images: imgs.length,
    noAlt: imgs.filter(i => !i.hasAttribute('alt') && !i.closest('[aria-hidden="true"]') && !i.getAttribute('aria-label') && i.getAttribute('role') !== 'presentation').map(i => (i.currentSrc || i.src).slice(-90)),
    brokenImages: imgs.filter(i => i.complete && i.naturalWidth === 0 && i.src && i.loading !== 'lazy').map(i => i.src.slice(-120)),
    h1: [...document.querySelectorAll('h1')].map(h => h.innerText.trim().slice(0, 90)),
    years: [...new Set((document.body.innerText.match(/(?:©|copyright)[^\n]{0,60}/gi) || []))].slice(0, 3),
    zoomBlocked: /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b(?!\.\d)/i.test(document.querySelector('meta[name=viewport]')?.content || ''),
    lorem: (document.body.innerText.match(/lorem ipsum|coming soon|under construction|your text here|add your heading/gi) || []).slice(0, 3),
    zeros: (document.body.innerText.match(/(?:^|\n)\s*0\s*[+%]?\s*\n[^\n]{3,40}/g) || []).slice(0, 4).map(s => s.trim()),
    links: [...document.links].map(a => ({ href: a.href, text: a.innerText.trim().slice(0, 50) })),
    text: document.body.innerText,
  };
};

(async () => {
  const [dir, ...urls] = process.argv.slice(2);
  const b = await chromium.launch({ headless: true, executablePath: process.env.CHROME || undefined });
  for (const url of urls) {
    const u = new URL(url), bare = u.host.replace(/^www\./, ''), out = { site: bare, url, at: new Date().toISOString() };
    const gate = new Fetcher({ scope: [{ host: bare }, { host: 'www.' + bare }] });
    const allowed = async x => (await gate.robotsFor(x)).allows(new URL(x).pathname);
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.route('**/*', r => ['GET', 'HEAD', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort());
    const p = await ctx.newPage(), failed = new Set(), errors = new Set();
    p.on('response', r => { if (r.status() >= 400 && r.request().method() === 'GET' && r.url().includes(bare)) failed.add(`${r.status()} ${r.request().resourceType()} ${r.url().slice(0, 140)}`); });
    try {
      if (!await allowed(url)) throw new Error('robots.txt asks not to read this');
      const t = Date.now();
      await p.goto(url, { waitUntil: 'load', timeout: 45000 }); out.loadMs = Date.now() - t;
      await p.waitForTimeout(2500);
      for (let y = 0; y < 12; y++) { await p.mouse.wheel(0, 900); await p.waitForTimeout(150); }
      await p.waitForTimeout(1500);
      out.desktop = await p.evaluate(inPage);
      await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(600);
      await p.screenshot({ path: path.join(dir, bare + '-1280.png') });
      await p.setViewportSize({ width: 375, height: 800 }); await p.waitForTimeout(1500);
      const m = await p.evaluate(inPage); out.phone = { w: m.w, scrollW: m.scrollW, brokenImages: m.brokenImages };
      await p.screenshot({ path: path.join(dir, bare + '-375.png') });
      out.failed = [...failed]; out.final = p.url();
      const own = l => /^https?:/.test(l.href) && new URL(l.href).host.replace(/^www\./, '') === bare;
      const pick = (...res) => { for (const re of res) { const l = out.desktop.links.find(l => own(l) && re.test(l.href + ' ' + l.text) && !/blog\/|login|cart|checkout/i.test(l.href)); if (l) return l.href.split('#')[0]; } };
      const plan = pick(/care[- ]?plan/i, /maint(ai|e)n/i, /website[- ]?(care|support|management)/i, /support/i, /pricing/i);
      out.contact = pick(/contact/i, /get[- ]in[- ]touch|quote|start/i) || null;
      if (plan && await allowed(plan)) {
        await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(1000);
        const r = await p.goto(plan, { waitUntil: 'load', timeout: 45000 }); await p.waitForTimeout(1200);
        out.plan = { url: p.url(), status: r && r.status(), title: await p.title(), text: (await p.evaluate(() => document.body.innerText)).slice(0, 12000) };
      }
      out.desktop.text = out.desktop.text.slice(0, 9000); delete out.desktop.links;
    } catch (e) { out.error = String(e.message).split('\n')[0]; }
    await ctx.close(); console.log(JSON.stringify(out));
  }
  await b.close();
})();
