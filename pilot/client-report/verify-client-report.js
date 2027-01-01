#!/usr/bin/env node
'use strict';
// Proves the client report: the numbers, both options, and that nothing touches at any width.
//   node verify-client-report.js [--shots]     needs puppeteer (looked up here, then in ~/vintinuum-api)
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { readChecks, buildModel } = require('./lib/model');
const { render } = require('./lib/render');
const D = __dirname, S = path.join(D, 'samples');
let pass = 0, fail = 0;
const ok = (c, name, extra = '') => { c ? pass++ : fail++; if (!c || process.env.VERBOSE) console.log(`${c ? 'ok  ' : 'FAIL'} ${name}${c ? '' : ' ' + extra}`); };
const throws = (fn, re, name) => { try { fn(); ok(false, name, 'did not throw'); } catch (e) { ok(re.test(e.message), name, e.message); } };
const J = f => JSON.parse(fs.readFileSync(path.join(S, 'checks', f), 'utf8'));
const C = f => readChecks(J(f));

const mk = (o = {}) => ({ schema: 'vintinuum.site-check/1', site: { url: 'https://a.example/', name: 'A' }, checkedAt: '2026-12-31T00:00:00Z', pages: [{ url: 'https://a.example/', status: 200 }], checks: [], findings: [], ...o });
const one = (o, more = {}) => buildModel({ option: 'A', checks: readChecks(mk(o)), ...more });
const link = (e, sev = 'high') => ({ type: 'broken-link', severity: sev, message: 'Broken link', evidence: e });
const W = 'x'.repeat(300);
const stress = {
  long: buildModel({ option: 'B', client: 'A client with a very long trading name and partners ' + W, checks: [1, 2, 3].flatMap(n => readChecks(mk({
    site: { url: `https://${n}.example/${W}`, name: n === 2 ? 'W'.repeat(90) : `Site number ${n} with a long and wordy name for a small company` },
    pages: Array.from({ length: 40 }, (_, i) => ({ url: `https://${n}.example/${i}/${W}`, status: i === 3 ? 500 : 200 })),
    checks: [{ id: 'l', label: 'A check with quite a long label ' + W, status: 'fail', covers: ['broken-link'], note: W }, { id: 's', label: 'Skipped one', status: 'skipped' }],
    findings: [...Array.from({ length: 30 }, (_, i) => link(`https://dead${i}.example/${W}`)), { type: 'weird', severity: 'low', message: 'Unheard of ' + W }, { type: 'seo', severity: 'medium', message: 'Missing meta description' }, { type: 'performance', severity: 'medium', message: 'Page size is large: 900.0KB' }] }))) }),
  empty: one({}),
  down: one({ pages: [{ url: 'https://a.example/', error: 'timeout' }], findings: [{ type: 'availability', severity: 'high', message: 'Timed out after 20s' }] }),
};

function logic() {
  // Worked out by hand from the E52KKCS fixture reports: 5 dead links (24, capped), 4 images (21), 1 description (6).
  const w1 = buildModel({ option: 'A', checks: C('demo-agency-week-1.json') }).sites[0];
  ok(w1.findings.length === 10 && w1.score === 49, 'week 1 demo agency: 10 findings, score 49', `${w1.findings.length} ${w1.score}`);
  const w2 = buildModel({ option: 'A', checks: C('demo-agency-week-2.json'), previous: C('demo-agency-week-1.json') }).sites[0];
  ok(w2.score === 55 && w2.delta === 6, 'week 2 score 55, up 6', `${w2.score} ${w2.delta}`);
  const c = w2.changes;
  ok(c.fixed.length === 3 && c.fresh.length === 1 && c.open.length === 7 && !c.unknown.length, 'changes: 3 fixed, 1 new, 7 still open', JSON.stringify([c.fixed.length, c.fresh.length, c.open.length]));
  ok(/photos\.example\.test/.test(c.fresh[0].evidence), 'the new one is the photo link that was added');
  ok(w2.groups.map(g => g.rule.id).join() === 'broken-link,image-alt,description-missing', 'ranked by impact');
  ok(w2.groups.reduce((t, g) => t + g.points, 0) === 100 - w2.score, 'points shown add up to what the score lost');
  const files = { 'demo-agency-week-1.json': '../../fixtures/demo-site-1.html', 'cloudflow-week-1.json': '../../fixtures/demo-site-2.html', 'demo-agency-week-2.json': 'fixtures/demo-site-1-week-2.html', 'cloudflow-week-2.json': 'fixtures/demo-site-2-week-2.html' };
  for (const [f, page] of Object.entries(files)) {
    const again = require('./check-fixture').checkFixture(path.join(D, page), { url: J(f).site.url, name: J(f).site.name, at: J(f).checkedAt });
    ok(JSON.stringify(again.findings) === JSON.stringify(J(f).findings), `${f} matches a fresh run of the check`);
  }
  ok(stress.down.sites[0].score === null, 'a site that did not open gets no score, never 100');
  ok(one({}).sites[0].score === 100, 'nothing found on a page that opened is 100');
  const prev = readChecks(mk({ checkedAt: '2026-12-24T00:00:00Z', findings: [link('https://x.example')] }));
  ok(one({}, { previous: prev }).sites[0].changes.fixed.length === 1, 'gone after a real re-check counts as fixed');
  let m = one({ checks: [{ id: 'links', label: 'L', status: 'skipped', covers: ['broken-link'] }] }, { previous: prev }).sites[0].changes;
  ok(!m.fixed.length && m.unknown.length === 1, 'gone because the check was skipped is NOT called fixed');
  m = one({ pages: [{ url: 'https://a.example/', status: 500 }] }, { previous: prev }).sites[0];
  ok(!m.changes.fixed.length && m.delta === null, 'gone because the page failed is NOT called fixed');
  ok(one({ findings: [link('a'), link('a')] }, { previous: readChecks(mk({ checkedAt: '2026-12-24T00:00:00Z', findings: [link('a')] })) }).sites[0].changes.fresh.length === 1, 'a second copy of the same problem counts as new');
  throws(() => one({}, { previous: readChecks(mk()) }), /not older/, 'refuses a previous check that is not older');
  throws(() => buildModel({ option: 'C', checks: readChecks(mk()) }), /Option C/, 'refuses option C');
  throws(() => buildModel({ option: 'A', checks: [...readChecks(mk()), ...readChecks(mk())] }), /up to 1/, 'option A is one site');
  throws(() => buildModel({ option: 'B', checks: [1, 2, 3, 4].flatMap(() => readChecks(mk())) }), /up to 3/, 'option B is three sites at most');
  throws(() => readChecks(mk({ findings: [{ severity: 'purple', message: 'x' }] })), /severity/, 'refuses an unknown severity');
  throws(() => readChecks({ site: 'https://a.example', checkedAt: '2026-12-31' }), /findings/, 'refuses JSON with no findings list');
  throws(() => readChecks(mk({ checkedAt: 'soon' })), /date/, 'refuses JSON with no date');
  const evil = render(one({ site: { url: 'https://a.example/', name: '<script>alert(1)</script>' }, findings: [link('"><img src=x onerror=alert(1)>')] }));
  ok(!/<script|<img/i.test(evil), 'text from a checked site cannot become code');
  const stale = J('recommendations-week-2.json'); stale.items[0].fingerprint = 'old';
  const sm = buildModel({ option: 'B', checks: C('demo-agency-week-2.json'), recs: stale });
  ok(sm.warnings.length === 1 && !sm.sites[0].groups[0].rec.writtenBy, 'a recommendation written for older findings is not used');
  const bad = spawnSync(process.execPath, [path.join(D, 'build-report.js'), '--option', 'A', '--check', '/nope.json', '--out', path.join(os.tmpdir(), 'never.html')]);
  ok(bad.status === 1 && !fs.existsSync(path.join(os.tmpdir(), 'never.html')), 'a bad input writes no report and exits 1');
}

function samples() {
  const html = f => fs.readFileSync(path.join(S, f), 'utf8');
  const before = Object.fromEntries(names.map(n => [n, html(n)]));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'report-'));
  for (const line of fs.readFileSync(path.join(D, 'build-samples.sh'), 'utf8').split('\n').filter(l => l.startsWith('node build-report.js'))) {
    const out = path.join(tmp, 'x.html'), name = /--out samples\/(\S+)/.exec(line)[1];
    const C_ = 'samples/checks', note = /NOTE="([^"]+)"/.exec(fs.readFileSync(path.join(D, 'build-samples.sh'), 'utf8'))[1];
    execFileSync('bash', ['-c', line.replace(/--out \S+/, '--out "$OUT"')], { cwd: D, env: { ...process.env, C: C_, NOTE: note, OUT: out }, stdio: 'pipe' });
    ok(fs.readFileSync(out, 'utf8') === before[name], `${name} is what the generator makes today`);
  }
  fs.rmSync(tmp, { recursive: true });
  const a = before['option-a-week-2.html'], b = before['option-b-week-2.html'];
  for (const [n, h] of [['A', a], ['B', b]]) {
    for (const t of ['What changed since last week', 'What to fix, biggest first', 'What we checked', 'out of 100', 'The fix:']) ok(h.includes(t), `option ${n} has "${t}"`);
    ok(!/<script|src="http|href="http|url\(http|@import/i.test(h), `option ${n} loads nothing from outside`);
    ok(!/\$\d/.test(h), `option ${n} names no price`);
  }
  ok(!a.includes('What we recommend') && !a.includes('If you only do'), 'option A carries no recommendations');
  ok((b.match(/What we recommend/g) || []).length === 4 && b.includes('written by AI') && b.includes('If you only do'), 'option B has one recommendation per finding, says AI wrote them, and has the short plan');
  ok((b.match(/class="site"/g) || []).length === 2, 'option B covers two sites');
}

// Runs in the page. Any two pieces of text sharing pixels, or any text outside the page or its own box.
function collisions() {
  const out = [], boxes = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    if (!n.data.trim()) continue;
    const el = n.parentElement, st = getComputedStyle(el); if (st.visibility === 'hidden' || st.display === 'none') continue;
    const r = document.createRange(); r.selectNodeContents(n);
    // Line boxes are taller than the letters; trim each rect to roughly the glyphs.
    if (!el.checkVisibility()) continue; // inside a closed "show more" list; the open state is measured too
    for (const q of r.getClientRects()) if (q.width > 1 && q.height > 1) { const t = q.height * 0.2; boxes.push({ el, n, l: q.left, r: q.right, t: q.top + t, b: q.bottom - t, s: n.data.trim().slice(0, 40) }); }
  }
  for (const s of document.querySelectorAll('.eye,.brand svg')) { const q = s.getBoundingClientRect(); boxes.push({ el: s, n: s, svg: true, l: q.left, r: q.right, t: q.top, b: q.bottom, s: 'svg' }); }
  const w = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > w) out.push(`page scrolls sideways ${document.documentElement.scrollWidth}>${w}`);
  boxes.sort((a, b) => a.t - b.t);
  boxes.forEach((a, i) => {
    if (a.l < -0.5 || a.r > w + 0.5) out.push(`off the page: ${a.s}`);
    if (!a.svg) for (let p = a.el; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).display === 'inline' || p.closest('svg')) continue;
      const q = p.getBoundingClientRect(); if (a.l < q.left - 1 || a.r > q.right + 1 || a.t < q.top - 1 || a.b > q.bottom + 1) { out.push(`outside its box <${p.className || p.tagName}>: ${a.s}`); break; }
    }
    for (let j = i + 1; j < boxes.length && boxes[j].t < a.b; j++) {
      const b = boxes[j]; if (a.n === b.n || (a.svg && a.el.contains(b.el)) || (b.svg && b.el.contains(a.el))) continue;
      if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1) out.push(`"${a.s}" touches "${b.s}"`);
      // Side by side on one line with no gap also reads as touching.
      else if (!a.svg && !b.svg && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 3 && !/\s$/.test(a.l < b.l ? a.n.data : b.n.data) && !/^[\s.,:;)]/.test(a.l < b.l ? b.n.data : a.n.data) && Math.abs(Math.max(a.l, b.l) - Math.min(a.r, b.r)) < 3) out.push(`"${a.s}" runs into "${b.s}"`);
    }
  });
  const blocks = [...document.querySelectorAll('.page>*,.site>*,.finding>*,.body>*,.change,.tag,.pts,.checked>*,.hero>*')].map(e => [e, e.getBoundingClientRect()]);
  blocks.forEach(([e, a], i) => blocks.slice(i + 1).forEach(([f, b]) => { if (e.contains(f) || f.contains(e)) return; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`block ${e.className || e.tagName} touches ${f.className || f.tagName}`); }));
  return [...new Set(out)];
}

async function screens() {
  let pp; try { pp = require('puppeteer'); } catch { pp = require(path.join(os.homedir(), 'vintinuum-api/node_modules/puppeteer')); }
  const br = await pp.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const pg = await br.newPage(); const asked = [];
    pg.on('request', r => { if (!/^(data|about|file):/.test(r.url())) asked.push(r.url()); });
    const all = [...names.map(n => [n, fs.readFileSync(path.join(S, n), 'utf8')]), ...Object.entries(stress).map(([k, m]) => ['stress ' + k, render(m)])];
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'report-'));
    for (const [n, html] of all) {
      const f = path.join(tmp, 'p.html'); fs.writeFileSync(f, html);
      for (const w of [320, 375, 768, 1280, 1920]) {
        await pg.setViewport({ width: w, height: 900 }); await pg.goto('file://' + f); await pg.evaluate(() => document.fonts.ready);
        const hits = await pg.evaluate(collisions);
        ok(!hits.length, `${n} at ${w}: nothing touches`, hits.slice(0, 4).join(' | '));
        if (await pg.evaluate(() => { const d = [...document.querySelectorAll('details')]; d.forEach(x => { x.open = true; }); return d.length; })) { const more = await pg.evaluate(collisions); ok(!more.length, `${n} at ${w}, every list open: nothing touches`, more.slice(0, 4).join(' | ')); await pg.evaluate(() => document.querySelectorAll('details').forEach(x => { x.open = false; })); }
        if (process.argv.includes('--shots') && !n.startsWith('stress') && (w === 375 || w === 1280)) await pg.screenshot({ path: path.join(S, 'screenshots', n.replace('.html', `-${w}.png`)), fullPage: true });
      }
      await pg.emulateMediaType('print'); await pg.setViewport({ width: 688, height: 1000 });
      const hits = await pg.evaluate(collisions); ok(!hits.length, `${n} on paper: nothing touches`, hits.slice(0, 4).join(' | '));
      const pdf = await pg.pdf({ preferCSSPageSize: true, printBackground: true }); ok(Buffer.from(pdf.slice(0, 4)).toString() === '%PDF' && pdf.length > 10000, `${n} prints to PDF`);
      if (process.argv.includes('--shots') && !n.startsWith('stress')) fs.writeFileSync(path.join(S, n.replace('.html', '.pdf')), pdf);
      await pg.emulateMediaType(null);
    }
    ok(await pg.evaluate(() => document.fonts.check('700 20px Anek')), 'the built-in font loads');
    ok(!asked.length, 'no outside requests', asked.join());
    // The detector has to be able to fail.
    await pg.setContent('<body style="margin:0"><div>First line of text</div><div style="margin-top:-18px">Second line of text</div></body>'); ok((await pg.evaluate(collisions)).length > 0, 'control: the collision check catches overlapping text');
    await pg.setContent('<b>55</b><a>Demo Agency</a>'); ok((await pg.evaluate(collisions)).length > 0, 'control: it catches words run together');
    await pg.setContent('<body style="margin:0"><div style="width:3000px">' + 'word '.repeat(300) + '</div></body>'); ok((await pg.evaluate(collisions)).length > 0, 'control: it catches text off the page');
    fs.rmSync(tmp, { recursive: true });
  } finally { await br.close(); }
}
const names = ['option-a-first-week.html', 'option-a-week-2.html', 'option-b-week-2.html'];
(async () => { logic(); samples(); await screens(); console.log(`${pass}/${pass + fail} pass`); process.exit(fail ? 1 : 0); })().catch(e => { console.error(e); process.exit(1); });
