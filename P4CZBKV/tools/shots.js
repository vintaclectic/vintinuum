#!/usr/bin/env node
// Before and after pictures for a proof page: do what the visitor does, then photograph the window. usage: shots.js <ticket> <before|after> <outdir>
const { chromium } = require('/home/vinta/vintinuum-api/node_modules/playwright-core'); const U = 'http://127.0.0.1:18473';
const EXE = '/home/vinta/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell'; const [n, when, out] = process.argv.slice(2);
const ring = (p, x, y) => p.evaluate(([x, y]) => { const d = document.createElement('div'); d.style.cssText = `position:fixed;left:${x - 26}px;top:${y - 26}px;width:52px;height:52px;border:5px solid #c2185b;border-radius:50%;z-index:99999;box-sizing:border-box;box-shadow:0 0 0 2px #fff`; document.body.append(d); }, [x, y]);
const centre = async (l) => { const q = await l.boundingBox(); return [q.x + q.width / 2, q.y + q.height / 2]; };
const steps = {
  1: async (p) => { await p.goto(U + '/'); await p.getByRole('link', { name: 'See recent work' }).click(); await p.waitForTimeout(1800); },
  2: async (p) => { await p.goto(U + '/services/'); const l = p.getByRole('link', { name: 'Request a quote' }).first(); await l.evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(400); const [x, y] = await centre(l); await p.mouse.click(x, y); await p.waitForTimeout(1500); if (p.url().endsWith('/services/')) await ring(p, x, y); },
  3: async (p) => { await p.goto(U + '/projects/page/2/'); const l = p.locator('.mf-pages a', { hasText: 'Next' }); if (await l.count()) await l.first().click(); await p.waitForLoadState('load'); },
  4: async (p) => { await p.goto(U + '/contact/'); await p.fill('[name=mf_name]', 'Sam Visitor'); await p.fill('[name=mf_email]', 'sam@example.test'); await p.fill('[name=mf_message]', 'An alcove shelf, about 90 cm wide.'); await p.click('.mf-enquiry button'); await p.waitForSelector('.mf-status[data-state]', { timeout: 8000 }); await p.locator('.mf-status').evaluate((e) => e.scrollIntoView({ block: 'end' })); await p.evaluate(() => window.scrollBy(0, 60)); },
  5: async (p) => { await p.goto(U + '/contact/'); await p.locator('footer').evaluate((e) => e.scrollIntoView({ block: 'end' })); await p.waitForTimeout(300); },
};
(async () => { const b = await chromium.launch({ executablePath: EXE }); require('fs').mkdirSync(out, { recursive: true });
  for (const [name, width, height] of [['desktop', 1280, 800], ['phone', 375, 667]]) { const c = await b.newContext({ viewport: { width, height }, isMobile: width < 600, hasTouch: width < 600 }); const p = await c.newPage(); await steps[n](p); await p.screenshot({ path: `${out}/T${n}-${when}-${name}.jpg`, type: 'jpeg', quality: 78 }); console.log(n, when, name, p.url()); await c.close(); }
  await b.close(); })().catch((e) => { console.error(e); process.exit(1); });
