#!/usr/bin/env node
'use strict';
// The town page, in a real browser: draws, never overlaps or overflows, on phone to wide screen, empty / one / many buildings.
const path = require('path'), http = require('http'), fs = require('fs');
const puppeteer = require(path.join(process.env.HOME, 'vintinuum-api/node_modules/puppeteer'));
const ROOT = path.join(__dirname, '..'), OUT = process.env.SHOTS || '', LIVE = process.env.TOWN_URL || '';
const house = (lot, id, tick, long) => { const parts = [], put = (s, p, d, m, c) => parts.push({ n: parts.length + 1, by: 'ada', t: tick - 30 + Math.floor(parts.length / 2), s, p, d, r: 0, m, ...(c ? { c } : {}) });
  put('box', [0, 0, 0], [9, 0.3, 8], 'stone'); put('box', [0, 0.3, -3.4], [8, 3, 0.3], id % 2 ? 'brick' : 'plaster'); put('box', [-3.9, 0.3, 0], [0.3, 3, 6.6], 'brick'); put('box', [3.9, 0.3, 0], [0.3, 3, 6.6], 'timber'); put('arch', [0, 0.3, 3.4], [8, 3, 0.4], 'stone'); put('box', [2.8, 1, 3.5], [1, 1.2, 0.3], 'glass');
  put('gable', [0, 3.3, 0], [9, 2.6, 8], id % 3 ? 'tile' : 'thatch'); put('tree', [-4.6, 0, 4.6], [1.9, 4, 1.9], 'leaf'); put('lamp', [4.6, 0, 4.9], [0.3, 2.8, 0.3], 'metal'); put('cylinder', [3, 3.3, -2], [0.8, 3, 0.8], 'brick'); put('dome', [3, 6.3, -2], [1, 0.6, 1], 'metal'); put('stairs', [0, 0, 4.6], [2, 0.3, 1], 'stone'); put('pyramid', [0, 5.9, 0], [1, 1.4, 1], 'metal', '#c9a13b');
  return { id, lot, name: long ? 'The Exceedingly Long Name of the Hall of Uninterrupted Deliberation' : 'House ' + id, kind: 'hall', purpose: long ? 'A purpose that goes on. '.repeat(16) : 'Somewhere to sit.', open: false, founder: 'ada', founder_name: 'Ada', builders: ['Ada', 'Bo'], started_tick: tick - 30, done_tick: id % 4 ? tick - 10 : tick + 12, parts: parts.map((p, i) => (id % 4 ? p : { ...p, t: tick - 2 + i })) }; };
const world = (n, hour) => { const tick = 2400 + hour, b = []; for (let i = 0; i < n; i++) b.push(house([i % 5 - 2, Math.floor(i / 5) - 1], i + 1, tick, i === 0)); return { tick, last_tick_at: Date.now() / 1000, lot: 12, street: 5, reach: 7, buildings: b }; };
let bad = 0, n = 0; const ok = (c, w, g) => { n++; if (!c) bad++; if (!c || process.env.V) console.log(c ? 'PASS' : 'FAIL', w, c ? '' : JSON.stringify(g)); };
(async () => {
  const srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' }[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(s); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = LIVE || `http://127.0.0.1:${srv.address().port}/town.html`;
  const br = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const [w, h] of [[320, 640], [375, 812], [768, 1024], [1280, 800], [1920, 1080], [740, 360]]) for (const [count, hour] of [[0, 12], [1, 10], [14, 20]]) {
    const at = `${w}x${h}, ${count} buildings`, p = await br.newPage(), errs = [];
    await p.setViewport({ width: w, height: h }); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon\.ico$/.test(m.location().url || '')) errs.push(m.text()); });
    await p.setRequestInterception(true);
    p.on('request', (r) => (/\/api\/world\/town$/.test(r.url()) ? r.respond({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(world(count, hour)) }) : r.continue()));
    await p.goto(base + '?api=https://api.vintaclectic.com', { waitUntil: 'load' });
    await p.waitForFunction('window.VintTown && VintTown.town', { timeout: 60000 }).catch(() => {}); await new Promise((r) => setTimeout(r, 1500));
    if (count) { await p.evaluate(() => document.querySelector('#list button:last-child').click()); await new Promise((r) => setTimeout(r, 1800)); if (count === 14) await p.evaluate(() => document.querySelector('#all').click()); await new Promise((r) => setTimeout(r, 1800)); }
    const g = await p.evaluate(() => {
      const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, id: e.id || e.textContent.slice(0, 20) }; };
      const vis = (e) => e.getClientRects().length > 0, hit = (a, b) => a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5;
      const sets = [[...document.querySelectorAll('header,#stage,#side')], [...document.querySelectorAll('header>h1,header>#now,.tools>*')], [...document.querySelectorAll('#card,#list')], [...document.querySelectorAll('#list>button')]];
      const clash = []; for (const s of sets) { const b = s.filter(vis).map(box); b.forEach((x, i) => b.slice(i + 1).forEach((y) => { if (hit(x, y)) clash.push([x.id, y.id]); })); }
      const d = document.documentElement, out = [...document.querySelectorAll('header *,#stage,#card,#list')].filter(vis).map(box).filter((x) => x.l < -0.5 || x.r > innerWidth + 0.5 || x.b > innerHeight + 0.5);
      return { clash, out, wide: d.scrollWidth - innerWidth, tall: d.scrollHeight - innerHeight, stage: box(document.querySelector('#stage')), small: [...document.querySelectorAll('button,.tools a')].filter(vis).map(box).filter((x) => x.h < 44).length, calls: VintTown.renderer.info.render.calls, tris: VintTown.renderer.info.render.triangles };
    });
    ok(!g.clash.length && !g.out.length && g.wide <= 0 && g.tall <= 0, `nothing touches or spills: ${at}`, g); ok(g.stage.h >= 130, `the town has room: ${at}`, g.stage);
    ok(!g.small, `every button is 44px: ${at}`, g.small); ok(!errs.length, `no errors: ${at}`, errs.slice(0, 3)); ok(!count || g.tris > 500, `it draws: ${at}`, g);
    if (OUT) await p.screenshot({ path: path.join(OUT, `town-${w}-${count}.png`) });
    if (count === 14 && w === 1280) {
      await p.click('#replay'); await new Promise((r) => setTimeout(r, 700)); ok(await p.evaluate(() => document.querySelector('#now').textContent === 'Replaying'), 'replay runs'); await p.click('#replay'); ok(await p.evaluate(() => /14 buildings/.test(document.querySelector('#now').textContent)), 'and comes back to now');
    }
    await p.close();
  }
  await br.close(); srv.close(); console.log(`${n - bad}/${n} pass`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
