#!/usr/bin/env node
'use strict';
/**
 * Website check for real, live sites (card 7VN2CYS).
 *
 *   node pilot/site-check/check.js --all            every site in sites.owned.json
 *   node pilot/site-check/check.js --site <id>      one of them
 *   options: --sites <file>  --out <dir>
 *
 * It only reads (GET/HEAD), one request per second at most, inside the scope
 * listed for each site, and it obeys robots.txt. Output: one JSON file per site,
 * format described in README.md. A site being broken is a result, so the exit
 * code is 0 whenever every check finished; 1 means the checker itself failed.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Fetcher, AGENT_TOKEN, redact } = require('./lib/fetcher');
const { analyzePage } = require('./lib/analyze');
const RULES = require('./lib/rules');

const SCHEMA = 'site-check/1';
const WEIGHT = { high: 15, medium: 6, low: 2 };
const RANK = { high: 0, medium: 1, low: 2 };
// Judged from the HTML alone; on a script-built page they may be wrong.
const NEEDS_BROWSER = new Set(['no-headings', 'no-h1', 'no-title', 'no-description', 'html-lang']);
// A plain GET on these can still change something or start a login.
const LEAVE_ALONE = /(^|[\/_.-])(log-?out|sign-?out|log-?in|sign-?in|__auth|auth|oauth|unsubscribe|delete|remove|checkout|cart|admin|wp-admin|api)([\/_.?-]|$)/i;
const HEAVY_ASSET = 1024 * 1024;

const isHtml = r => /text\/html|application\/xhtml/i.test(r.headers['content-type'] || '');
const gone = s => s === 404 || s === 410 || s >= 500;

async function checkSite(site, opts = {}) {
  const maxPages = opts.maxPages ?? site.maxPages ?? 5;
  const maxProbes = opts.maxProbes ?? site.maxProbes ?? 150;
  const f = new Fetcher({ scope: site.scope, ...opts.fetcher });
  const started = Date.now();
  const found = new Map();
  const notChecked = [];
  const pages = [];
  const out = { status: 'completed', error: null, redirects: [], tls: null };

  const add = (rule, page, evidence, line = null, unsure = false) => {
    if (!found.has(rule)) found.set(rule, { rule, instances: [], unsure: true });
    const r = found.get(rule);
    if (!unsure) r.unsure = false;
    r.instances.push({ page: redact(page), evidence: redact(evidence), line });
  };

  // 1. the front door
  let home = null;
  try {
    home = await f.fetch('GET', site.start, { wantBody: true });
    out.redirects = home.hops; out.tls = home.tls;
  } catch (e) {
    out.redirects = e.hops || [];
    out.error = { kind: e.kind || 'internal', code: e.code || null, message: e.message };
    if (e.code === 'ESCOPE') { out.status = 'redirects_off_site'; add('redirect-off-site', site.start, `goes to ${new URL(e.target).host}`); }
    else if (e.code === 'EROBOTS') { out.status = 'blocked_by_robots'; notChecked.push({ what: 'The whole site', why: e.message }); }
    else if (e.kind === 'tls') { out.status = 'unreachable'; add('tls-invalid', site.start, `${e.code}: ${e.message.split('\n')[0].slice(0, 160)}`); }
    else if (e.kind === 'redirect') { out.status = 'unreachable'; add('redirect-broken', site.start, e.message); }
    else if (e.code === 'EBODYTOOLARGE' || e.code === 'EDECODE') { out.status = 'unreadable'; add('page-unreadable', site.start, e.message); }
    else if (['dns', 'timeout', 'network'].includes(e.kind)) { out.status = 'unreachable'; add('site-unreachable', site.start, e.message); }
    else throw e;                                          // a bug in the checker is not the site's fault
  }

  if (home) {
    if (home.headers['cf-mitigated'] === 'challenge' || home.status === 401 || home.status === 403 || home.status === 429) {
      out.status = 'refused';
      out.error = { kind: 'refused', code: String(home.status), message: 'the site turned the checker away' };
      notChecked.push({ what: 'The whole site', why: `It answered ${home.status} to an automated visit. People may still see it normally.` });
    } else if (home.status >= 400) {
      out.status = 'error_page'; add('site-error', home.url, `answered ${home.status}`);
    } else if (!isHtml(home)) {
      out.status = 'not_a_web_page'; notChecked.push({ what: 'Page content', why: `The address returns ${home.headers['content-type'] || 'no content type'}, not a web page.` });
    } else await walk();
  }

  // 2. http → https, certificate age. Asked even when https failed: both can be wrong.
  const startUrl = new URL(home ? home.url : site.start);
  if (startUrl.protocol === 'https:' && !startUrl.port && !['blocked_by_robots', 'refused'].includes(out.status)) {
    const plain = `http://${startUrl.host}${startUrl.pathname}`;
    try {
      const r = await f.fetch('HEAD', plain, { noFollow: true });
      const to = r.headers.location ? new URL(r.headers.location, plain) : null;
      if (r.status < 300 || (to && to.protocol !== 'https:')) add('no-https-redirect', plain, to ? `redirects to ${to.protocol}//${to.host}` : `answered ${r.status} without moving to https`);
    } catch (e) { if (e.code === 'EBUDGET' || e.kind === 'internal') throw e; /* port 80 closed is fine */ }
  }
  if (out.tls) {
    out.tls.daysLeft = Math.floor((Date.parse(out.tls.validTo) - Date.now()) / 864e5);
    if (out.tls.daysLeft < 14) add('tls-expiring', startUrl.href, `expires ${out.tls.validTo.slice(0, 10)} (${out.tls.daysLeft} days)`);
  }
  if (out.redirects.length > 2) add('redirect-chain', site.start, `${out.redirects.length} redirects`);

  async function walk() {
    const queue = [], seenPage = new Set([home.url]);
    const links = new Map(), assets = new Map(), external = new Set(), leftAlone = new Set();

    const read = (res) => {
      const a = analyzePage(res);
      pages.push({
        url: redact(res.url), status: res.status, ttfbMs: res.ttfbMs, transferKb: +(res.transferBytes / 1024).toFixed(1),
        decodedKb: +(res.decodedBytes / 1024).toFixed(1), truncated: res.truncated, ...a.facts,
      });
      for (const i of a.issues) add(i.rule, res.url, i.evidence, i.line, (a.facts.jsDependent && NEEDS_BROWSER.has(i.rule)) || (res.truncated && /^no-/.test(i.rule)));
      const note = (map, item) => {
        if (!f.inScope(item.url)) { external.add(item.url); return; }
        const u = new URL(item.url);
        if (LEAVE_ALONE.test(u.pathname + u.search)) { leftAlone.add(u.href); return; }
        if (!map.has(u.href)) map.set(u.href, []);
        map.get(u.href).push({ page: res.url, line: item.line, label: item.text || item.kind });
        if (map === links && !queue.includes(u.href)) queue.push(u.href);
      };
      a.links.forEach(l => note(links, l));
      a.assets.forEach(l => note(assets, l));
      return a;
    };
    read(home);

    // Does a page that cannot exist answer 404? If not, "broken" means nothing here.
    let trust404 = true;
    const fake = new URL(`no-such-page-${crypto.randomBytes(6).toString('hex')}`, home.url).href;
    try {
      const r = await f.fetch('GET', fake, { wantBody: false });
      if (r.status < 400) { trust404 = false; add('soft-404', home.url, `a made-up address answered ${r.status}`); }
    } catch (e) { if (!e.kind) throw e; }

    const verdict = new Map([[home.url, { ok: true, status: home.status }]]);
    const judge = (url, v) => verdict.set(url, v);

    // read a handful of pages in full
    while (pages.length < maxPages && queue.length) {
      const url = queue.shift();
      if (seenPage.has(url)) continue;
      seenPage.add(url);
      try {
        const r = await f.fetch('GET', url, { wantBody: true });
        judge(url, { ok: !gone(r.status), status: r.status });
        if (r.status < 400 && isHtml(r) && (r.url === url || !seenPage.has(r.url))) { seenPage.add(r.url); read(r); }
      } catch (e) { if (!failed(url, e)) break; }
    }
    // then only ask whether the rest exist
    const rest = [...new Set([...links.keys(), ...assets.keys()])].filter(u => !verdict.has(u));
    const probing = rest.slice(0, maxProbes);
    for (const url of probing) {
      try {
        let r = await f.fetch('HEAD', url);
        // Plenty of servers answer HEAD wrongly. Never call a link broken on HEAD alone.
        if (r.status >= 400) r = await f.fetch('GET', url, { wantBody: false });
        judge(url, { ok: !gone(r.status), status: r.status });
        const size = Number(r.headers['content-length']);
        if (r.status < 400 && assets.has(url) && size > HEAVY_ASSET) add('heavy-asset', url, `${(size / 1048576).toFixed(1)} MB`);
      } catch (e) { if (!failed(url, e)) break; }
    }

    function failed(url, e) {
      if (e.code === 'EBUDGET') return false;
      if (!e.kind) throw e;
      if (e.code === 'EROBOTS') judge(url, { ok: null, skipped: 'robots' });
      else if (e.code === 'ESCOPE') judge(url, { ok: null, skipped: 'leaves the approved scope' });
      else if (e.kind === 'timeout' || e.code === 'EBODYTOOLARGE' || e.code === 'EDECODE') { judge(url, { ok: null, skipped: e.message }); add('page-unreadable', url, e.message); }
      else judge(url, { ok: false, status: e.code || e.kind });
      return true;
    }

    let broken = 0, robotsSkipped = 0, checked = 0;
    for (const [map, rule] of [[links, 'broken-link'], [assets, 'broken-asset']]) {
      for (const [url, uses] of map) {
        const v = verdict.get(url);
        if (!v) continue;
        checked++;
        if (v.skipped === 'robots') robotsSkipped++;
        if (v.ok !== false) continue;
        broken++;
        if (!trust404 && v.status === 404) continue;
        for (const use of uses.slice(0, 5)) add(rule, use.page, `${url} answers ${v.status}${use.label ? ` ("${use.label}")` : ''}`, use.line);
      }
    }
    const left = [...links.keys(), ...assets.keys()].filter(u => !verdict.has(u)).length;
    out.links = { internalFound: links.size, assetsFound: assets.size, checked, broken, externalFound: external.size, externalHosts: [...new Set([...external].map(u => new URL(u).host))].sort().slice(0, 50) };
    if (external.size) notChecked.push({ what: `${external.size} links or files on other websites`, why: 'We only visit sites you approved.' });
    if (left) notChecked.push({ what: `${left} more addresses on this site`, why: 'Over the limit for one check.' });
    if (robotsSkipped) notChecked.push({ what: `${robotsSkipped} addresses`, why: 'The site’s robots.txt asks automated visitors not to read them.' });
    if (leftAlone.size) notChecked.push({ what: `${leftAlone.size} login, account or action addresses`, why: 'Even a plain visit could start or change something.' });
    if (pages.some(p => p.jsDependent)) notChecked.push({ what: 'Text that scripts add after loading', why: 'The check reads the page as sent and does not run its scripts.' });
  }

  const findings = [...found.values()].map(({ rule, instances, unsure }) => ({
    id: rule, ...RULES[rule], confidence: unsure ? 'needs_browser_check' : 'confirmed',
    count: instances.length, instances: instances.slice(0, 200),
  })).sort((a, b) => RANK[a.severity] - RANK[b.severity] || b.count - a.count || a.id.localeCompare(b.id));

  const sum = { high: 0, medium: 0, low: 0, unconfirmed: 0 };
  let score = 100;
  for (const x of findings) {
    if (x.confidence !== 'confirmed') { sum.unconfirmed++; continue; }
    sum[x.severity]++; score -= WEIGHT[x.severity];
  }
  // Down is zero. Not looked at is null, never zero and never 100.
  if (['unreachable', 'error_page'].includes(out.status)) score = 0;
  else if (out.status !== 'completed') score = null;

  return {
    schema: SCHEMA,
    site: { id: site.id, name: site.name, start: site.start, finalUrl: home ? redact(home.url) : null },
    status: out.status, error: out.error, score: score === null ? null : Math.max(0, score), summary: sum,
    startedAt: new Date(started).toISOString(), finishedAt: new Date().toISOString(), durationMs: Date.now() - started,
    findings, pages, links: out.links || null, redirects: out.redirects, tls: out.tls,
    robots: [...f.robots.values()].map(r => ({ origin: r.origin, status: r.status, state: r.state, crawlDelay: r.crawlDelay || 0, note: r.note || r.error || null })),
    notChecked,
    checker: { agent: AGENT_TOKEN, scope: site.scope, minGapMs: f.minGapMs, maxPages, maxProbes, maxRequests: f.maxRequests },
    requests: f.log,
  };
}

async function main(argv) {
  const opt = k => { const i = argv.indexOf('--' + k); return i < 0 ? null : argv[i + 1]; };
  const file = opt('sites') || path.join(__dirname, 'sites.owned.json');
  const all = JSON.parse(fs.readFileSync(file, 'utf8')).sites;
  const id = opt('site');
  const sites = argv.includes('--all') ? all : all.filter(s => s.id === id);
  if (!sites.length) { console.error(`usage: check.js --all | --site <${all.map(s => s.id).join('|')}> [--sites file] [--out dir]`); return 1; }
  const dir = opt('out') || path.join(__dirname, 'results', new Date().toISOString().slice(0, 10));
  fs.mkdirSync(dir, { recursive: true });
  let bad = 0;
  for (const s of sites) {
    try {
      const r = await checkSite(s);
      fs.writeFileSync(path.join(dir, `${s.id}.json`), JSON.stringify(r, null, 2) + '\n');
      console.log(`${s.id}: ${r.status}, score ${r.score ?? 'n/a'}, ${r.summary.high} high / ${r.summary.medium} medium / ${r.summary.low} low, ${r.pages.length} pages, ${r.requests.length} requests, ${(r.durationMs / 1000).toFixed(0)}s`);
    } catch (e) { bad++; console.error(`${s.id}: CHECKER FAILED ${e.stack}`); }
  }
  return bad ? 1 : 0;
}

if (require.main === module) main(process.argv.slice(2)).then(c => { process.exitCode = c; });
module.exports = { checkSite, SCHEMA, RULES };
