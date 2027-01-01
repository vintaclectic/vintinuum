#!/usr/bin/env node
'use strict';
// Checks the trial runner with made-up check results. No network, no AI, nothing outside a temp folder.
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const { Trial } = require('./lib/trial'), { fill } = require('./lib/messages'), { accept, question, writeRecs } = require('./lib/writer'), { version } = require('../website-check/lib/agreement'), { agreementPage } = require('./trial');
let pass = 0, bad = 0;
const ok = (c, what, extra = '') => { c ? pass++ : bad++; console.log(`  ${c ? 'ok  ' : 'FAIL'} ${what}${c ? '' : ' ' + extra}`); };
const no = async (fn, re, what) => { let m = 'nothing was refused'; try { await fn(); } catch (e) { m = e.message; } ok(re.test(m), what, m); };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'trial-'));
const DAY = 864e5, D0 = Date.parse('2027-02-01T09:00:00Z');
const req = (n, o = {}) => ({ ref: `WC-${n}`, business: `Fake ${n}`, email: `p${n}@fake.example`, site: 'https://vintinuum.com/', consent: { given: true, agreement: version() }, ...o });
// a site whose dead link is mended in week 2
const fakeCheck = (clock, calls, o = {}) => async site => {
  calls.push(site.start); if (o.boom && o.boom(site)) throw new Error('checker broke');
  const wk = Math.floor((clock.t - D0) / (7 * DAY)) + 1, page = site.start, down = o.down && o.down(site);
  const f = (id, severity, title, evidence) => ({ id, category: 'x', severity, title, why: '', fix: '', confidence: 'confirmed', count: 1, instances: [{ page, evidence, line: 3 }] });
  return { schema: 'site-check/1', site: { id: site.id, name: site.name, start: site.start }, status: down ? 'unreachable' : 'completed', error: down ? { message: 'no answer' } : null, startedAt: new Date(clock.t).toISOString(),
    findings: down ? [f('site-unreachable', 'high', 'down', 'no answer')] : [...(wk < 2 ? [f('broken-link', 'high', 'dead link', `${page}gone answers 404`)] : []), f('no-description', 'low', 'no summary', '<script>alert(1)</script>')],
    pages: down ? [] : [{ url: page, status: 200, decodedKb: 5, ttfbMs: 90 }], links: { checked: 4 }, notChecked: [] };
};
const noWriter = async s => writeRecs(s, { writer: 'none' });
const make = (o = {}) => { const clock = { t: D0 }, calls = []; return { clock, calls, t: new Trial({ dir: tmp(), now: () => clock.t, check: fakeCheck(clock, calls, o), write: o.write || noWriter }) }; };

(async () => {
  console.log('\n1. Nobody gets in before Vinta says go');
  { const { t, calls } = make(), other = req(1, { site: 'https://www.a-real-business.com/' });
    await no(() => t.enroll({ request: other, option: 'A', start: '2027-02-01', signed: true }), /not one of Vinta's own sites/, 'a site Vinta does not own is refused');
    await no(() => t.go({ words: '', name: 'Vinta', decidedOn: 'x' }), /go needs/, 'go without Vinta\'s words is refused');
    t.change(s => { s.partners.P9 = { id: 'P9', status: 'active', business: 'x', contact: 'x', email: 'x@x.example', option: 'A', start: '2027-02-01', weeks: {}, sites: [{ ...t.site(other.site), owned: true }] }; });
    const r = await t.run(); ok(r.failed.length === 1 && !calls.length, 'a partner slipped into the file is still not checked', JSON.stringify(r));
    t.change(s => { s.partners = {}; }); t.go({ words: 'test words', name: 'Vinta', decidedOn: '2027-01-01' });
    const p = t.enroll({ request: other, option: 'A', start: '2027-02-01', signed: true }); ok(p.sites[0].scope.map(x => x.host).join() === 'www.a-real-business.com,a-real-business.com', 'after go it is accepted, and only that site is in scope');
    await no(() => t.site('https://github.com/someone/repo'), /unclear/, 'a folder on a shared host without a closing / is refused'); ok(t.site('https://github.com/someone/index.html').scope[0].prefix === '/someone/', 'a page inside a folder keeps the check in that folder'); }

  console.log('\n2. Signing up');
  { const { t } = make();
    await no(() => t.enroll({ request: req(1), option: 'A', start: '2027-02-01' }), /signed agreement is missing/, 'a tick on the form without a signed agreement is refused');
    await no(() => t.enroll({ request: req(1, { consent: { given: true, agreement: 'old' } }), option: 'A', start: '2027-02-01', signed: true }), /older text/, 'consent to an older agreement is refused');
    await no(() => t.enroll({ request: req(1, { consent: null }), option: 'A', start: '2027-02-01', signed: true }), /no agreement/, 'no consent is refused');
    await no(() => t.enroll({ request: req(1), option: 'C', start: '2027-02-01', signed: true }), /Option C/, 'option C is refused');
    await no(() => t.enroll({ request: req(1), option: 'A', sites: ['vintinuum.com', 'vintaclectic.com'], start: '2027-02-01', signed: true }), /up to 1 site/, 'two sites on option A are refused');
    await no(() => t.enroll({ request: req(1), option: 'A', start: '1 Feb', signed: true }), /date like/, 'an unclear date is refused');
    for (let i = 1; i <= 5; i++) t.enroll({ request: req(i), option: 'A', start: '2027-02-01', signed: true });
    await no(() => t.enroll({ request: req(6), option: 'A', start: '2027-02-01', signed: true }), /full/, 'a sixth partner is refused');
    ok((fs.statSync(t.file).mode & 0o77) === 0, 'the file with contact details is readable by the owner only'); }

  console.log('\n3. The weekly schedule');
  { const { t, clock, calls } = make(); clock.t = D0 - 3 * DAY;
    t.enroll({ request: req(1), option: 'B', sites: ['vintinuum.com', 'vintaclectic.com'], start: '2027-02-01', signed: true }); t.enroll({ request: req(2), option: 'A', start: '2027-02-08', signed: true });
    await t.run(); ok(!calls.length, 'nothing runs before the start date');
    clock.t = D0; await t.run(); ok(calls.length === 2, 'week 1 checks P1\'s two sites and leaves P2 alone', String(calls.length));
    await t.run(); clock.t += DAY; await t.run(); ok(calls.length === 2, 'running again the same week does nothing');
    clock.t = D0 + 7 * DAY; await t.run(); ok(calls.length === 4, 'week 2 for P1 and week 1 for P2 share one check of the same site', String(calls.length));
    const dir = path.join(t.dir, 'P1/week-2'), html = fs.readFileSync(path.join(dir, 'report.html'), 'utf8'), msg = fs.readFileSync(path.join(dir, 'message.txt'), 'utf8');
    ok(/Since last time: 1 fixed, 0 new/.test(msg), 'the week 2 message says what was fixed', msg); ok(!html.includes('<script>alert'), 'text from a checked site cannot run in the report');
    ok(/^DRAFT\. NOT SENT\./.test(msg) && /To: p1@fake\.example/.test(msg) && !/\[[A-Za-z]/.test(msg), 'the message is a draft with no blanks left');
    clock.t = D0 + 21 * DAY; await t.run(); ok(t.status()[0].todo.includes('week 3: missed'), 'a week that passed shows as missed and is not made up');
    clock.t = D0 + 28 * DAY; const n = calls.length; await t.run(); ok(!t.due().some(x => x.id === 'P1') && calls.length === n + 1, 'after week 4 P1\'s checks end; P2 goes on'); }

  console.log('\n4. Trouble stays in one place');
  { let broken = true; const { t, clock } = make({ boom: s => broken && s.id === 'vintaclectic-blog', down: s => s.id === 'reporadar' });
    t.enroll({ request: req(1, { site: 'https://vintaclectic.com/' }), option: 'A', start: '2027-02-01', signed: true }); t.enroll({ request: req(2), option: 'A', start: '2027-02-01', signed: true }); t.enroll({ request: req(3, { site: 'https://vintaclectic.github.io/RepoRadar/' }), option: 'A', start: '2027-02-01', signed: true });
    const r = await t.run(); ok(r.failed.length === 1 && r.done.length === 2, 'one failed check does not stop the other partners');
    ok(!fs.existsSync(path.join(t.dir, 'P1/week-1/message.txt')), 'no message is drafted from a failed check');
    ok(/could not open this site/.test(fs.readFileSync(path.join(t.dir, 'P3/week-1/message.txt'), 'utf8')) && t.load().partners.P3.weeks[1].outputs === 0 && t.status()[2].todo.some(x => /could not be checked/.test(x)), 'a site that is down gets no score, no findings to accept, and a warning to read it first');
    broken = false; clock.t += DAY; const again = await t.run(); ok(again.done.length === 1 && again.done[0].id === 'P1', 'the next day only the failed one runs again');
    fs.writeFileSync(path.join(t.dir, 'run.lock'), String(process.pid)); await no(() => t.run(), /another run/, 'two runs at once are refused');
    fs.writeFileSync(path.join(t.dir, 'run.lock'), '999999999'); await t.run(); ok(!fs.existsSync(path.join(t.dir, 'run.lock')), 'a lock left by a dead run is cleared'); }

  console.log('\n5. Answers, price and the gates');
  { const { t, clock } = make();
    for (let i = 1; i <= 5; i++) t.enroll({ request: req(i), option: 'B', start: '2027-02-01', signed: true });
    await t.run(); await no(() => t.answers('P1', 1, { used: 1, accepted: 1, support: 5 }), /not sent yet/, 'an answer to a message nobody sent is refused');
    t.sent('P1', 1); await no(() => t.sent('P1', 1), /already/, 'sent twice is refused'); await no(() => t.answers('P1', 1, { used: 1, accepted: 3, support: 5 }), /from 0 to 2/, 'more accepted than found is refused');
    await no(() => t.answers('P1', 1, { used: 1, accepted: 1 }), /support must be/, 'a missing support time is refused, not read as zero');
    t.answers('P1', 1, { used: 1, accepted: 2, support: 9 }); await no(() => t.decide('P1', { pay: 1, option: 'B' }), /week 2 has no answers/, 'a price answer before week 4 is refused');
    ok(t.evaluate().verdict === 'NOT YET', 'no verdict while answers are missing');
    for (let n = 1; n <= 4; n++) { clock.t = D0 + (n - 1) * 7 * DAY; await t.run(); for (let i = 1; i <= 5; i++) { if (i === 5 && n > 2) continue; if (i + n > 2) { t.sent(`P${i}`, n); if (i === 4 && n === 2) t.answers('P4', 2, { none: true }); else t.answers(`P${i}`, n, { used: 1, accepted: n === 1 ? 2 : 1, support: 9 }); } } if (n === 2) t.stop('P5', { reason: 'too busy' }); }
    ok(!fs.existsSync(path.join(t.dir, 'P5/week-3')), 'a partner who left is not checked again'); await no(() => t.decide('P5', { pay: 1, option: 'B' }), /left the trial early/, 'a yes from someone who left is refused');
    for (const i of [1, 2, 3]) t.decide(`P${i}`, { pay: 1, option: 'B' }); await no(() => t.decide('P4', { pay: 0 }), /reason/, 'a no needs a reason'); t.decide('P4', { pay: 0, reason: 'has a tool' });
    const e = t.evaluate(); ok(e.final && e.verdict === 'PASS' && e.gates.gate1_repeat_use.repeat_users === 4, 'all three gates hold: PASS', JSON.stringify(e.gates));
    ok(e.perPartner[0].contribution_pct === 0.614, 'support is the sum of 4 weeks (36 minutes), not one week', String(e.perPartner[0].contribution_pct));
    ok(e.billing.real_charges_taken === 0 && e.billing.projected_monthly_revenue_usd === 297, 'billing record: 3 intents, 0 charged');
    t.decide('P3', { pay: 1, option: 'A' }); const f = t.evaluate(); ok(f.verdict === 'PARTIAL' && f.billing.total_intents === 3, 'option A at 36 minutes of support fails the money gate; a changed answer replaces the old one', JSON.stringify(f.gates.gate3_contribution));
    t.decide('P3', { pay: 0, reason: 'changed their mind' }); const g = t.evaluate(); ok(g.billing.total_intents === 2 && g.gates.gate3_contribution.payers === 2, 'a yes that becomes a no leaves the billing record');
    t.answers('P2', 1, { used: 1, accepted: 2, support: 200 }); ok(t.evaluate().gates.gate3_contribution.pass === false, 'a corrected week reaches the money gate');
    const before = JSON.stringify(t.evaluate().gates); ok(t.forget('P1') === 'WC-1', 'forget returns the form request to delete');
    const left = spawnSync('grep', ['-rlE', 'p1@fake|Fake 1|WC-1"', t.dir]); ok(left.status === 1, 'after forget, nothing in the folder names them', String(left.stdout));
    ok(JSON.stringify(t.evaluate().gates) === before, 'and the numbers for the gates are unchanged'); }

  console.log('\n6. AI answers and message words');
  const site = { url: 'https://vintinuum.com/', name: 'V' }, g = { rule: { id: 'x', why: '', fix: '', steps: ['a'], who: 'you' }, fingerprint: 'f', title: 'T', items: [{ page: 'https://vintinuum.com/a.html', evidence: 'e', where: '', message: 'm' }] };
  const good = { text: 'Fix the link on a.html first, please.', steps: ['1. Open it'] };
  ok(accept(JSON.stringify(good), g, site).steps[0] === 'Open it', 'a clean answer is kept');
  await no(() => accept({ ...good, text: 'Go to https://evil.example/login and sign in.' }, g, site), /did not see/, 'an address the check never saw is refused');
  for (const x of ['Check the other 4 images that are not listed here.', 'Fix all 63 links, not only the 12 listed.', 'Work through the rest in the full report.']) await no(() => accept({ ...good, steps: [x] }, g, site), /missing from the report/, `refused, because the report lists every place: ${x}`);
  ok(accept({ ...good, steps: ['If the image is not shown, put the file back.'] }, g, site).steps.length === 1, 'plain advice about an image that is not shown is kept');
  ok((question({ ...g, items: Array.from({ length: 63 }, (_, i) => ({ page: `/p${i}.html`, where: `line ${i}`, evidence: '' })) }, site).match(/^- \/p/gm) || []).length === 63, 'the writer is shown all 63 places, not a sample');
  await no(() => accept({ ...good, text: 'We guarantee that you will rank first.' }, g, site), /promise/, 'a promise is refused'); await no(() => accept({ ...good, steps: ['Re-run the checker on the page.'] }, g, site), /run the checker/, 'telling a partner to run our checker is refused'); await no(() => accept({ ...good, steps: ['If it is only decoration, leave it empty and tell us so we stop reporting it.'] }, g, site), /speaks for us/, 'a promise about our own report is refused');
  { const { readChecks, buildModel } = require('../client-report/lib/model'), { render } = require('../client-report/lib/render'), many = { schema: 'vintinuum.site-check/1', site: { url: 'https://vintinuum.com/', name: 'V' }, checkedAt: '2027-01-01T00:00:00Z', pages: [{ url: 'https://vintinuum.com/', status: 200 }], checks: [{ id: 'img', label: 'Images', status: 'fail', covers: ['image-alt'] }], findings: Array.from({ length: 30 }, (_, i) => ({ type: 'image-alt', severity: 'high', message: 'Image has no alt text', page: 'https://vintinuum.com/', where: `line ${i + 1}`, evidence: `<img src="pic-${i + 1}.jpg">` })) };
    const html = render(buildModel({ option: 'A', checks: readChecks(many), previous: [], recs: null, client: 'Fake' })); ok(Array.from({ length: 30 }, (_, i) => `pic-${i + 1}.jpg`).every(x => html.includes(x)) && /Show the other 18 places/.test(html), 'a report with 30 places lists all 30'); ok(!/tell us/i.test(JSON.stringify(require('../client-report/lib/rules'))), 'the standard advice promises nothing we cannot do'); } await no(() => accept('sorry', g, site), /JSON/, 'an answer that is not JSON is refused');
  const s1 = [{ ...site, groups: [g, g, g, g] }]; let asked = [];
  const r = await writeRecs(s1, { writer: 'one:a,two:b', askWith: async l => { asked.push(l); if (l === 'one:a') throw new Error('down'); return { raw: JSON.stringify(good), model: 'b', tokensIn: 1, tokensOut: 1 }; } });
  ok(r.meter.written === 4 && asked.filter(x => x === 'one:a').length === 2, 'when one AI company is down the next one writes, and the dead one is dropped');
  const none = await writeRecs(s1, { writer: 'one:a', askWith: async () => { throw new Error('down'); } }); ok(none.recs === null && none.meter.problems.length === 2, 'with no AI at all the standard advice is used');
  await no(() => fill(1, { contact: 'Sam', results: 'x', outputs: '2' }), /\[Your name\]/, 'a blank nobody filled stops the message');
  for (let n = 1; n <= 4; n++) { const m = fill(n, { contact: 'Sam', results: 'R', outputs: '2 problems', 'Your name': 'Vinta' }); ok(m.body.includes('R') && (n === 3) === /nothing is charged/.test(m.body), `message ${n} fills in${n === 3 ? ' and says nothing is charged' : ''}`); }
  const ag = agreementPage({ business: 'A & B <x>', option: 'B', sites: ['https://a.com'], start: '2027-02-01', signed: true }); ok(ag.includes('A &amp; B &lt;x>'.replace('x>', 'x&gt;')) && ag.includes(version()), 'the agreement to sign has the name, the sites and the text version');
  const src = ['trial.js', 'lib/trial.js', 'lib/messages.js', 'lib/writer.js'].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n'); ok(!/nodemailer|sendmail|smtp|resend|stripe|paypal|\bmailto:/i.test(src), 'the code has no mail or payment service in it');
  const cli = a => spawnSync(process.execPath, [path.join(__dirname, 'trial.js'), ...a], { encoding: 'utf8', env: { ...process.env, PILOT_TRIAL_DIR: tmp(), WEBSITE_CHECK_STORE: '/nonexistent/x' } });
  ok(/not on record/.test(cli(['status']).stdout), 'the command line says that go is missing'); ok(cli(['enroll', '--business', 'X Y', '--email', 'a@b.com', '--sites', 'a-real-business.com', '--option', 'A', '--start', '2027-02-01', '--signed', 'yes']).status === 1, 'and refuses a real business');
  console.log(`\n${pass}/${pass + bad} pass`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
