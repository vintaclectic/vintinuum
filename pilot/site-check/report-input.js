#!/usr/bin/env node
'use strict';
/**
 * Turns a site-check/1 result into the check JSON that pilot/client-report reads
 * (`vintinuum.site-check/1`, card 6M8DX2W).
 *
 *   node pilot/site-check/report-input.js results/<date>/<site>.json > site.json
 *   node pilot/client-report/build-report.js --option A --check site.json --out report.html
 */
const fs = require('fs');

// our finding id → the report's rule id. Every one needs a rule in
// client-report/lib/rules.js, or the report can only print our title.
const TO_REPORT = {
  'site-unreachable': 'unreachable', 'site-error': 'page-error', 'redirect-broken': 'unreachable', 'page-unreadable': 'unreachable',
  'redirect-off-site': 'redirects', 'redirect-chain': 'redirects',
  'tls-invalid': 'certificate', 'tls-expiring': 'certificate', 'no-https-redirect': 'no-https-redirect', 'mixed-content': 'mixed-content',
  'broken-link': 'broken-link', 'bad-link': 'broken-link', 'broken-asset': 'missing-file', 'soft-404': 'soft-404',
  'img-alt': 'image-alt', 'input-label': 'form-label', 'control-name': 'control-name', 'html-lang': 'language-missing',
  'no-headings': 'headings', 'no-h1': 'headings', 'no-viewport': 'viewport-missing', 'zoom-blocked': 'zoom-blocked',
  'no-title': 'title-missing', 'no-description': 'description-missing', noindex: 'noindex',
  'heavy-html': 'page-heavy', 'no-compression': 'page-heavy', 'heavy-asset': 'page-heavy', 'page-too-large': 'page-heavy',
  'slow-response': 'slow', 'blocking-script': 'scripts-blocking',
};
// Their evidence holds a number that moves every week. The report tells "same problem"
// by the evidence text, so for these it goes in `where` instead.
const MOVING = new Set(['slow-response', 'heavy-html', 'no-compression', 'heavy-asset', 'page-too-large', 'tls-expiring', 'page-unreadable']);

const CHECKS = [
  ['opens', 'Pages open', ['site-unreachable', 'site-error', 'redirect-broken', 'page-unreadable', 'redirect-off-site', 'redirect-chain']],
  ['secure', 'Secure connection', ['tls-invalid', 'tls-expiring', 'no-https-redirect', 'mixed-content']],
  ['links', 'Links and files on your own site', ['broken-link', 'bad-link', 'broken-asset', 'soft-404']],
  ['images', 'Images have descriptions', ['img-alt']],
  ['forms', 'Fields, buttons and links have names', ['input-label', 'control-name']],
  ['structure', 'Headings and language', ['no-headings', 'no-h1', 'html-lang']],
  ['phones', 'Works on phones', ['no-viewport', 'zoom-blocked']],
  ['search', 'Title and summary for search results', ['no-title', 'no-description', 'noindex']],
  ['speed', 'Download size, answer time and scripts that hold up the page', ['heavy-html', 'no-compression', 'heavy-asset', 'page-too-large', 'slow-response', 'blocking-script']],
];

function toReportInput(r) {
  if (r.schema !== 'site-check/1') throw new Error(`not a site-check/1 result: ${r.schema}`);
  const url = r.site.start;
  const sure = r.findings.filter(f => f.confidence === 'confirmed');
  const unsure = r.findings.filter(f => f.confidence !== 'confirmed');
  const findings = sure.flatMap(f => f.instances.map(i => ({
    rule: TO_REPORT[f.id] || `site-check:${f.id}`, type: f.category, severity: f.severity, message: f.title, page: i.page,
    where: [i.line ? `line ${i.line}` : '', MOVING.has(f.id) ? i.evidence : ''].filter(Boolean).join(', '),
    evidence: MOVING.has(f.id) ? '' : i.evidence,
  })));
  const read = r.pages.length > 0;
  const checks = CHECKS.map(([id, label, ours]) => {
    const covers = [...new Set(ours.map(k => TO_REPORT[k]).filter(Boolean))];
    if (sure.some(f => ours.includes(f.id))) return { id, label, covers, status: 'fail', note: '' };
    if (!read) return { id, label, covers, status: 'skipped', note: 'The site could not be read.' };
    const maybe = unsure.filter(f => ours.includes(f.id));
    // "Could not tell" is neither a pass nor a fault.
    if (maybe.length) return { id, label, covers, status: 'skipped', note: 'Scripts build part of this page, so this needs a look in a browser.' };
    return { id, label, covers, status: 'pass', note: id === 'links' && r.links ? `${r.links.checked} addresses tried. Links to other websites were not opened.` : '' };
  });
  return {
    schema: 'vintinuum.site-check/1', engine: r.schema, site: { url, name: r.site.name }, checkedAt: r.startedAt,
    pages: read ? r.pages.map(p => ({ url: p.url, status: p.status, bytes: Math.round(p.decodedKb * 1024), ms: p.ttfbMs }))
      : [{ url, status: null, error: (r.error && r.error.message) || (r.findings[0] && r.findings[0].instances[0].evidence) || r.status }],
    checks, limits: r.notChecked.map(n => `${n.what}: ${n.why}`), findings,
  };
}

if (require.main === module) {
  if (!process.argv[2]) { console.error('usage: report-input.js <result.json>'); process.exit(1); }
  console.log(JSON.stringify(toReportInput(JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))), null, 2));
}
module.exports = { toReportInput, TO_REPORT };
