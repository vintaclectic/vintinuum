#!/usr/bin/env node
'use strict';
// The whole 4-week loop with 5 FAKE partners on Vinta's own sites. Real: the form, the website checks, the AI writing,
// the reports, the gates. Made up: the partners, the calendar and every answer they give. Takes about 30 minutes.
//   node dry-run.js            writes dry-run/ (log, summary, one sample per option)
const fs = require('fs'), os = require('os'), path = require('path');
const { Trial } = require('./lib/trial'), { writeRecs } = require('./lib/writer'), { checkSite } = require('../site-check/check');
const { createServer } = require('../website-check/server'), { list } = require('../website-check/lib/intake'), { version } = require('../website-check/lib/agreement');
const OUT = path.join(__dirname, 'dry-run'), DAY = 864e5, START = '2027-01-11', D0 = Date.parse(`${START}T09:00:00Z`);
const V = 'https://vintinuum.com/', BLOG = 'https://vintaclectic.com/', API = 'https://api.vintaclectic.com/', RADAR = 'https://vintaclectic.github.io/RepoRadar/', OLD = 'https://dirrm.vintinuum.com/';
// share: how much of each report they say they could use as it was. support: our minutes per week.
const CAST = [
  { name: 'Fake Agency One', option: 'B', sites: [V, BLOG, API], share: 0.9, support: [12, 9, 7, 6], end: { pay: 1, option: 'B' } },
  { name: 'Fake Maintainer Two', option: 'A', sites: [RADAR], share: 1, support: [6, 4, 3, 3], end: { pay: 1, option: 'A' } },
  { name: 'Fake Studio Three', option: 'B', sites: [BLOG, OLD], share: 0.85, support: [14, 10, 6, 5], end: { pay: 0, reason: 'made up: already has a tool' } },
  { name: 'Fake Freelancer Four', option: 'A', sites: [V], share: 1, support: [5, 5, 4, 2], silent: 2, end: { pay: 1, option: 'B' } },
  { name: 'Fake Shop Five', option: 'B', sites: [API, RADAR], share: 0.8, support: [10, 8], leaves: 2, end: { reason: 'made up: too busy' } },
];
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trial-dry-')), store = path.join(tmp, 'requests.jsonl'), lines = [], t0 = Date.now();
  const log = x => { const l = `${new Date().toISOString().slice(0, 19)}Z  ${x}`; lines.push(l); console.log(l); };
  const expect = (c, x) => { log(`${c ? 'PASS' : 'FAIL'}  ${x}`); if (!c) fails++; }; let fails = 0, checks = 0, requests = 0;
  const clock = { t: D0 - 3 * DAY }, meters = [];
  const trial = new Trial({ dir: path.join(tmp, 'trial'), now: () => clock.t, log, sample: 'Dry run on our own websites. The partner is made up. The check is real.',
    check: async s => { const r = await checkSite(s); checks++; requests += r.requests.length; const odd = r.requests.filter(q => !['GET', 'HEAD'].includes(q.method)).length; log(`   checked ${s.start}: ${r.status}, ${r.requests.length} requests`); if (odd) fails++; return r; },
    write: async s => { const w = await writeRecs(s); meters.push(w.meter); return w; } });

  log(`dry run starts. Agreement version ${version()}. Made-up calendar: week 1 is ${START}.`);
  // sign-up goes through the real form server, on this machine, with its switch on
  const srv = createServer({ enabled: true, store }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}/api/website-check/`;
  for (const [i, c] of CAST.entries()) { const r = await fetch(base + 'apply', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ business: c.name, site: c.sites[0], email: `partner${i + 1}@fake.example`, worry: 'Made up for the dry run.', consent: true, agreement: version() }) }); c.ref = (await r.json()).ref; }
  srv.close(); const rows = list(store); expect(rows.length === 5, 'five requests came in through the form');
  let refused = ''; try { trial.enroll({ request: { ...rows[0], site: 'https://a-real-business.com/' }, option: 'A', start: START, signed: true }); } catch (e) { refused = e.message; } expect(/not on record/.test(refused), `a real business is refused: ${refused}`);
  for (const c of CAST) { c.id = trial.enroll({ request: rows.find(r => r.ref === c.ref), option: c.option, sites: c.sites, start: START, signed: true, contact: c.name.split(' ').slice(1).join(' '), stack: 'made up' }).id; trial.baseline(c.id, { minutes: 45, tools: 'made up', pain: 'made up' }); }
  await trial.run(); expect(checks === 0, 'nothing is checked before the start date');

  for (let n = 1; n <= 4; n++) {
    clock.t = D0 + (n - 1) * 7 * DAY; log(`--- week ${n}, made-up date ${new Date(clock.t).toISOString().slice(0, 10)}`);
    const here = CAST.filter(c => !c.gone), r = await trial.run(); expect(r.done.length === here.length && !r.failed.length, `week ${n}: ${r.done.length} of ${here.length} reports and messages drafted`);
    const again = await trial.run(); expect(!again.done.length, `week ${n}: running it again does nothing`);
    for (const c of here) {
      const w = trial.load().partners[c.id].weeks[n]; clock.t += 60e3; trial.sent(c.id, n); // in the trial, Vinta does this after sending by hand
      if (c.silent === n) trial.answers(c.id, n, { none: true }); else trial.answers(c.id, n, { used: 1, accepted: Math.round(w.outputs * c.share), support: c.support[n - 1], ...(n === 1 ? { ttfa: 30 } : {}) });
      if (c.leaves === n) { trial.stop(c.id, c.end); c.gone = true; log(`${c.id} leaves after week ${n}`); }
    }
  }
  CAST.filter(c => !c.gone).forEach(c => trial.decide(c.id, c.end));
  const e = trial.evaluate(), s = trial.load(), weeks = Object.values(s.partners).flatMap(p => Object.entries(p.weeks).map(([n, w]) => ({ id: p.id, option: p.option, n, ...w })));
  expect(weeks.length === 18, `18 partner weeks done (4 partners x 4, 1 partner x 2); got ${weeks.length}`);
  expect(e.final, `the gates give a verdict on the made-up answers: ${e.verdict}`); expect(e.billing.real_charges_taken === 0, `billing record: ${e.billing.total_intents} made-up yeses, 0 charged`);
  const drafts = weeks.map(w => path.join(trial.dir, w.id, `week-${w.n}`)); expect(drafts.every(d => fs.existsSync(path.join(d, 'report.html')) && /^DRAFT\. NOT SENT/.test(fs.readFileSync(path.join(d, 'message.txt'), 'utf8'))), 'every week has a report and an unsent draft');
  const sum = k => meters.reduce((t, m) => t + (m[k] || 0), 0), asked = sum('asked'), written = sum('written'); expect(written > 0, `AI wrote ${written} of ${asked} recommendations`);
  const B = weeks.filter(w => w.option === 'B'), p1 = B.filter(w => w.id === 'P1').reduce((t, w) => t + w.writer.usd, 0);
  trial.forget('P5'); expect(!fs.existsSync(path.join(trial.dir, 'P5')) && JSON.stringify(trial.evaluate().gates) === JSON.stringify(e.gates), 'deleting the partner who left keeps the gate numbers');

  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  for (const [id, n, as] of [['P1', 2, 'sample-option-b-week-2'], ['P2', 4, 'sample-option-a-week-4'], ['P1', 3, 'sample-price-week-3']]) { const d = path.join(trial.dir, id, `week-${n}`); if (n !== 3) fs.copyFileSync(path.join(d, 'report.html'), path.join(OUT, `${as}.html`)); fs.copyFileSync(path.join(d, 'message.txt'), path.join(OUT, `${as}.txt`)); }
  const writers = meters.reduce((o, m) => { for (const k in m.by) o[k] = (o[k] || 0) + m.by[k]; return o; }, {});
  const out = { note: 'Partners, dates and answers are made up. Checks, reports and AI writing are real. The verdict says the machinery works, nothing about demand.', ranAt: new Date(t0).toISOString(), minutes: Math.round((Date.now() - t0) / 6e4), liveChecks: checks, requestsToOwnSites: requests, ai: { asked, written, writers, tokensIn: sum('tokensIn'), tokensOut: sum('tokensOut'), listPriceUsd: +sum('usd').toFixed(4), answersWithNoPrice: sum('usdUnknown'), seconds: sum('seconds'), p1FourWeeksUsd: +p1.toFixed(4), problems: meters.flatMap(m => m.problems) }, weeks: weeks.map(({ id, option, n, outputs, scores, needs, answers }) => ({ id, option, week: +n, outputs, scores, needs, madeUpAnswers: answers })), evaluation: e, failures: fails };
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(out, null, 2) + '\n'); log(`${fails ? 'DRY RUN FAILED' : 'DRY RUN PASSED'}: ${checks} live checks, ${requests} requests, ${out.minutes} minutes`);
  fs.writeFileSync(path.join(OUT, 'log.txt'), lines.join('\n') + '\n'); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
