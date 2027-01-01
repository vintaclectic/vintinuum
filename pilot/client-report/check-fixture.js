#!/usr/bin/env node
'use strict';
// Runs the E52KKCS check on one of our own demo pages and writes check JSON the
// report can read. The E52KKCS script only returns markdown, so its lines are read back.
//   node check-fixture.js <page.html> --url <address> --name <name> --at <ISO date> --out <file.json>
const fs = require('fs');
const path = require('path');
const { runWorkflow } = require('../../scripts/run-site-health-workflow.js');

function checkFixture(file, { url, name, at }) {
  const t0 = process.hrtime.bigint();
  const run = runWorkflow(path.resolve(file));
  if (!run.success) throw new Error(run.error);
  const html = fs.readFileSync(file, 'utf8');
  const lineAt = i => html.slice(0, i).split('\n').length;
  const images = [...html.matchAll(/<img[^>]*>/gi)];
  const seen = new Map();
  const findings = [];
  let type = '';
  for (const line of run.report.split('\n')) {
    const h = /^### (.+)$/.exec(line); if (h) { type = h[1].toLowerCase(); continue; }
    const m = /^\d+\. \S+ \*\*(HIGH|MEDIUM|LOW)\*\* - (.+)$/.exec(line); if (!m) continue;
    const f = { type, severity: m[1].toLowerCase(), message: m[2], page: url };
    const img = /^Image (\d+) missing alt/.exec(m[2]);
    const link = /^Broken or unresolvable link: (.+)$/.exec(m[2]);
    if (img) { const tag = images[img[1] - 1]; f.where = `image ${img[1]}, line ${lineAt(tag.index)}`; f.evidence = tag[0]; }
    if (link) { const from = seen.get(link[1]) || 0, i = html.indexOf(link[1], from); seen.set(link[1], i + 1); f.where = `line ${lineAt(i)}`; f.evidence = link[1]; }
    findings.push(f);
  }
  if (findings.length !== run.issueCount) throw new Error(`read ${findings.length} findings back, the check reported ${run.issueCount}`);
  const check = (id, label, covers, note) => ({ id, label, covers, note, status: findings.some(f => covers.includes(require('./lib/rules').ruleFor(f).id)) ? 'fail' : 'pass' });
  return {
    schema: 'vintinuum.site-check/1', engine: 'E52KKCS fixture check', site: { url, name }, checkedAt: at,
    pages: [{ url, status: 200, bytes: Buffer.byteLength(html), ms: Number((process.hrtime.bigint() - t0) / 1000n) / 1000 }],
    checks: [
      check('images', 'Images have descriptions', ['image-alt'], ''),
      check('links', 'Links lead somewhere', ['broken-link'], 'On these demo pages we look for known dead addresses in the page code. We do not click each link.'),
      check('search', 'Title and summary for search results', ['title-missing', 'description-missing'], ''),
      check('structure', 'The page has headings', ['headings'], ''),
      check('speed', 'Page size and scripts that hold it up', ['page-heavy', 'scripts-blocking'], 'Read from the page code. Loading time was not measured.'),
    ],
    findings,
  };
}
module.exports = { checkFixture };
if (require.main === module) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf('--' + k); return i < 0 ? '' : a[i + 1]; };
  if (!a[0] || !opt('url') || !opt('at') || !opt('out')) { console.error('usage: check-fixture.js <page.html> --url U --name N --at ISO --out F'); process.exit(1); }
  const r = checkFixture(a[0], { url: opt('url'), name: opt('name') || opt('url'), at: opt('at') });
  fs.writeFileSync(opt('out'), JSON.stringify(r, null, 2) + '\n');
  console.log(`${opt('out')}: ${r.findings.length} findings`);
}
