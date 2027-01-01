#!/usr/bin/env node
'use strict';
/**
 * Verifier for the website check (card 7VN2CYS).
 *   node pilot/site-check/verify-site-check.js            local servers + the saved results
 *   node pilot/site-check/verify-site-check.js --live     also runs the real check on our own sites
 * The local servers record what actually arrived, so the promises (read-only, one
 * request a second, robots, scope) are measured from the other end of the wire.
 */
const fs = require('fs'), os = require('os'), path = require('path');
const http = require('http'), https = require('https'), zlib = require('zlib');
const { execFileSync, spawnSync } = require('child_process');
const { checkSite, SCHEMA, RULES } = require('./check');
const { Fetcher } = require('./lib/fetcher');
const { policyFor } = require('./lib/robots');
const { analyzePage } = require('./lib/analyze');
const { toReportInput, TO_REPORT } = require('./report-input');

let pass = 0, fail = 0;
const ok = (name, cond, got) => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (got === undefined ? '' : ' → ' + JSON.stringify(got))); } };
const group = t => console.log('\n' + t);
const html = (body, head = '') => `<!doctype html><html lang="en"><head><title>T</title><meta name="description" content="d"><meta name="viewport" content="width=device-width">${head}</head><body><h1>Hi</h1>${'<p>plain words on the page </p>'.repeat(12)}${body}</body></html>`;
const ids = r => r.findings.map(f => f.id);
const listen = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)));

/** Everything a saved result must satisfy. Returns the list of problems. */
function problems(results, owned) {
  const bad = [];
  const all = [];
  for (const r of results) {
    const site = owned.find(s => s.id === r.site?.id);
    if (r.schema !== SCHEMA) bad.push('schema');
    if (!site) { bad.push(`unknown site ${r.site?.id}`); continue; }
    for (const k of ['status', 'summary', 'findings', 'pages', 'notChecked', 'requests', 'robots', 'startedAt', 'finishedAt']) if (r[k] === undefined) bad.push(`${site.id}: no ${k}`);
    if (!(r.score === null || (Number.isInteger(r.score) && r.score >= 0 && r.score <= 100))) bad.push(`${site.id}: score ${r.score}`);
    if (r.status === 'completed' && !r.pages.length) bad.push(`${site.id}: completed with no page`);
    for (const f of r.findings) {
      if (!RULES[f.id] || !f.title || !f.why || !f.fix || !['high', 'medium', 'low'].includes(f.severity)) bad.push(`${site.id}: finding ${f.id} incomplete`);
      if (!f.instances.length || f.count < f.instances.length) bad.push(`${site.id}: finding ${f.id} has no evidence`);
    }
    for (const q of r.requests) {
      const u = new URL(q.url);
      if (!['GET', 'HEAD'].includes(q.method)) bad.push(`${site.id}: ${q.method} sent`);
      if (!site.scope.some(s => s.host === u.host && (u.pathname === '/robots.txt' || u.pathname.startsWith(s.prefix || '/')))) bad.push(`${site.id}: touched ${u.host}${u.pathname}`);
      all.push(Date.parse(q.at));
    }
    const first = new Map();
    for (const q of r.requests) { const u = new URL(q.url); if (!first.has(u.origin)) first.set(u.origin, u.pathname); }
    for (const [o, p] of first) if (p !== '/robots.txt') bad.push(`${site.id}: read ${o}${p} before robots.txt`);
  }
  all.sort((a, b) => a - b);
  for (let i = 1; i < all.length; i++) if (all[i] - all[i - 1] < 1000) bad.push(`requests ${all[i] - all[i - 1]}ms apart`);
  return bad;
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-check-'));
  const fast = { retryWaitMs: 10, timeoutMs: 1500 };
  const servers = [];

  group('A. reading real-world HTML');
  {
    const run = (t, extra) => analyzePage({ url: 'https://x.test/', text: t, headers: { 'content-encoding': 'gzip' }, ...extra });
    const has = (r, id) => r.issues.filter(i => i.rule === id).length;
    let r = run(html('<script>var s = "<img src=a><a href=\'/ghost\'></a>";</script><!-- <img src=b> <a href="/old">x</a> --><img src=c alt="">'));
    ok('markup inside scripts and comments is ignored', has(r, 'img-alt') === 0 && r.links.length === 0, [r.issues, r.links]);
    r = run('<html lang=en><head><meta content="later" name=description><meta content="width=device-width" name=viewport><title>A</title></head><body><h1><span>Nested</span> title</h1><a href=/one>One</a></body>');
    ok('unquoted and re-ordered attributes, nested headings', r.issues.length === 0 && r.links[0]?.url === 'https://x.test/one', r);
    r = run(html('<a href="/x"><i class="fa"></i></a><a href="/y"><img src=y alt="Why"></a><button aria-label="Close"></button><input placeholder=a><label>Name <input></label><input type=hidden>'));
    ok('nameless link found, named ones not', has(r, 'control-name') === 1, r.issues);
    ok('placeholder-only field found, labelled and hidden ones not', has(r, 'input-label') === 1, r.issues);
    r = run('<html><head><svg><title>icon</title></svg></head><body></body></html>');
    ok('an svg title is not the page title', has(r, 'no-title') === 1);
    r = run(html('<script src="http://x.test/a.js"></script><a href="http://[bad">b</a>', '<script src="/b.js"></script><script defer src="/c.js"></script>'));
    ok('mixed content, unreadable link, one blocking script', has(r, 'mixed-content') === 1 && has(r, 'bad-link') === 1 && has(r, 'blocking-script') === 1, r.issues);
    r = run('<html lang=en><body><div id=root></div><script src=/app.js></script></body></html>');
    ok('script-built page is recognised', r.facts.jsDependent === true);
    const t0 = Date.now();
    run('<a href="'.repeat(200000)); run('<'.repeat(500000)); run('<div>'.repeat(100000) + '</p>'.repeat(4000)); run('<div>'.repeat(40000) + '<img alt=x>'.repeat(4000));
    ok('hostile markup finishes quickly', Date.now() - t0 < 5000, Date.now() - t0);
  }

  group('B. robots.txt');
  {
    const two = policyFor('User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /search\nAllow: /\n', 'SiteHealthCheck');
    ok('two "*" groups are merged (vintaclectic.com has this)', !two.allows('/search?q=1') && two.allows('/2019/a.html'));
    const w = policyFor('User-agent: *\nDisallow: /*.pdf$\nDisallow: /a\nAllow: /a/b\nUser-agent: SiteHealthCheck\nDisallow: /only', 'SiteHealthCheck');
    ok('our own group replaces "*"', !w.allows('/only') && w.allows('/a'));
    const g = policyFor('User-agent: *\nDisallow: /*.pdf$\nDisallow: /a\nAllow: /a/b', 'SiteHealthCheck');
    ok('wildcard, end anchor, longest match', !g.allows('/x/y.pdf') && g.allows('/x.pdf?1') && !g.allows('/a/c') && g.allows('/a/b/c'));
  }

  group('C. a difficult site, seen from the server side');
  const seen = [];
  const foreign = []; const foreignSrv = http.createServer((q, s) => { foreign.push(q.url); s.end('x'); }); servers.push(foreignSrv);
  const fport = await listen(foreignSrv);
  const big = html('<p>' + 'words '.repeat(900000) + '</p>');
  const srv = http.createServer((q, s) => {
    seen.push({ m: q.method, u: q.url, t: performance.now() });
    const page = (b, h = {}) => { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...h }); s.end(q.method === 'HEAD' ? undefined : b); };
    const u = q.url;
    if (u === '/robots.txt') { s.writeHead(200, { 'content-type': 'text/plain' }); return s.end('User-agent: *\nDisallow: /private'); }
    if (u === '/') { s.writeHead(302, { location: '/home' }); return s.end(); }
    if (u === '/home') return page(zlib.gzipSync(html(`<a href="/ok">ok</a><a href="/gone">gone</a><a href="/headless">h</a><a href="/private/x">p</a><a href="/logout">bye</a><a href="/away">away</a><a href="/loop">loop</a><a href="http://127.0.0.1:${fport}/ext">ext</a><img src="/pic.png" alt="p">`)), { 'content-encoding': 'gzip' });
    if (u === '/ok') return page(html('fine'));
    if (u === '/headless') { if (q.method === 'HEAD') { s.writeHead(405); return s.end(); } return page(html('fine')); }
    if (u === '/away') { s.writeHead(301, { location: `http://127.0.0.1:${fport}/landing` }); return s.end(); }
    if (u === '/loop') { s.writeHead(302, { location: '/loop' }); return s.end(); }
    s.writeHead(404, { 'content-type': 'text/html' }); s.end('no');
  });
  servers.push(srv);
  const port = await listen(srv), host = `127.0.0.1:${port}`;
  const site = (p = '/') => ({ id: 't', name: 't', start: `http://${host}${p}`, scope: [{ host }] });
  {
    const r = await checkSite(site(), { maxPages: 2, fetcher: fast });
    ok('finishes and follows the redirect', r.status === 'completed' && r.site.finalUrl.endsWith('/home') && r.redirects.length === 1, [r.status, r.error]);
    const bl = r.findings.find(f => f.id === 'broken-link');
    ok('the missing page and the loop are broken links, nothing else is', bl?.count === 2 && /gone/.test(JSON.stringify(bl)) && /loop/.test(JSON.stringify(bl)), bl);
    ok('the missing picture is reported', r.findings.find(f => f.id === 'broken-asset')?.count === 1);
    ok('a server that rejects HEAD is asked again with GET', seen.some(x => x.u === '/headless' && x.m === 'GET'));
    ok('robots.txt is obeyed', !seen.some(x => x.u.startsWith('/private')));
    ok('log-out style links are left alone', !seen.some(x => x.u === '/logout'));
    ok('the other website never got a request', foreign.length === 0, foreign);
    ok('only GET and HEAD arrived', seen.every(x => ['GET', 'HEAD'].includes(x.m)));
    const gaps = seen.slice(1).map((x, i) => x.t - seen[i].t);
    ok(`never closer than one second on the wire (${seen.length} requests, min ${Math.round(Math.min(...gaps))}ms)`, Math.min(...gaps) >= 1000);
    ok('what was skipped is listed', r.notChecked.length >= 3);
  }

  group('D. the gate itself');
  {
    const f = new Fetcher({ scope: [{ host, prefix: '/RepoRadar/' }], ...fast });
    const code = async p => { try { await p; return 'sent'; } catch (e) { return e.code; } };
    const n = seen.length;
    ok('POST is refused', await code(f.raw('POST', `http://${host}/RepoRadar/`)) === 'EMETHOD');
    ok('another host is refused', await code(f.fetch('GET', `http://127.0.0.1:${fport}/`)) === 'ESCOPE');
    ok('a neighbour path on a shared host is refused', await code(f.fetch('GET', `http://${host}/Other/`)) === 'ESCOPE');
    ok('climbing out with .. is refused', await code(f.fetch('GET', `http://${host}/RepoRadar/../x`)) === 'ESCOPE');
    ok('refusals open no connection', seen.length === n);
    ok('the pace cannot be set below one second', new Fetcher({ scope: [{ host }], minGapMs: 5 }).minGapMs >= 1000);
  }

  group('E. failures seen on real pages');
  {
    let hits = 0;
    const odd = http.createServer((q, s) => {
      const t = { 'content-type': 'text/html' };
      if (q.url === '/robots.txt') { s.writeHead(404); return s.end(); }
      if (q.url === '/big') { s.writeHead(200, t); return s.end(big); }
      if (q.url === '/bomb') { s.writeHead(200, { ...t, 'content-encoding': 'gzip' }); return s.end(zlib.gzipSync(Buffer.alloc(40e6, 97))); }
      if (q.url === '/drip') { s.writeHead(200, t); const i = setInterval(() => s.write(' '), 100); s.on('close', () => clearInterval(i)); return; }
      if (q.url === '/flaky') { if (hits++ === 0) return q.socket.destroy(); s.writeHead(200, t); return s.end(html('ok')); }
      if (q.url === '/latin') { s.writeHead(200, { 'content-type': 'text/html; charset=iso-8859-1' }); return s.end(Buffer.from(html('').replace('<title>T', '<title>Café'), 'latin1')); }
      if (q.url === '/soft' || q.url.startsWith('/no-such')) { s.writeHead(200, t); return s.end(html('<a href="/soft">me</a>')); }
      if (q.url === '/500') { s.writeHead(500, t); return s.end('<html>oops'); }
      if (q.url === '/challenge') { s.writeHead(403, { ...t, 'cf-mitigated': 'challenge' }); return s.end('<html>wait'); }
      if (q.url === '/off') { s.writeHead(302, { location: `http://127.0.0.1:${fport}/login` }); return s.end(); }
      s.writeHead(404, t); s.end();
    });
    servers.push(odd);
    const h = `127.0.0.1:${await listen(odd)}`;
    const go = (p, o = {}) => checkSite({ id: 't', name: 't', start: `http://${h}${p}`, scope: [{ host: h }] }, { maxPages: 1, maxProbes: 2, fetcher: { ...fast, ...o } });
    let r = await go('/big', { maxBytes: 1e6 });
    ok('huge page: read up to the limit and said so', r.status === 'completed' && r.pages[0].truncated && ids(r).includes('page-too-large'), [r.status, r.error]);
    r = await go('/bomb', { maxBytes: 1e6 });
    ok('page that unpacks enormously is stopped, score unknown', r.status === 'unreadable' && r.score === null, [r.status, r.score]);
    r = await go('/drip');
    ok('a dripping server is cut off by the deadline', r.status === 'unreachable' && r.error.kind === 'timeout' && r.score === 0, r.error);
    r = await go('/flaky'); ok('one dropped connection is retried', r.status === 'completed', r.error);
    r = await go('/latin'); ok('older character sets are read correctly', r.pages[0]?.title === 'Café', r.pages[0]?.title);
    r = await go('/soft'); ok('missing pages that answer 200 are noticed', ids(r).includes('soft-404'), ids(r));
    r = await go('/500'); ok('an error page is not graded as content', r.status === 'error_page' && ids(r).join() === 'site-error' && r.score === 0, ids(r));
    r = await go('/challenge'); ok('a bot wall gives no score, not a bad one', r.status === 'refused' && r.score === null && !r.findings.length, [r.status, r.score]);
    const before = foreign.length;
    r = await go('/off'); ok('a redirect to another domain is reported, not followed', r.status === 'redirects_off_site' && foreign.length === before, r.status);
    r = await checkSite({ id: 't', name: 't', start: 'http://127.0.0.1:1/', scope: [{ host: '127.0.0.1:1' }] }, { fetcher: fast });
    ok('a dead server is reported as unreachable', r.status === 'unreachable' && r.score === 0, r.error);

    const mk = (name, san, days) => execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', String(days), '-subj', '/CN=' + name, '-addext', 'subjectAltName=' + san, '-keyout', path.join(tmp, name + '.key'), '-out', path.join(tmp, name + '.crt')], { stdio: 'ignore' });
    mk('good', 'IP:127.0.0.1', 5); mk('other', 'DNS:other.test', 90);
    const secure = async (name) => {
      const s = https.createServer({ key: fs.readFileSync(path.join(tmp, name + '.key')), cert: fs.readFileSync(path.join(tmp, name + '.crt')) }, (q, a) => { a.writeHead(q.url === '/' ? 200 : 404, { 'content-type': 'text/html' }); a.end(html('')); });
      servers.push(s); const hh = `127.0.0.1:${await listen(s)}`;
      return checkSite({ id: 't', name: 't', start: `https://${hh}/`, scope: [{ host: hh }] }, { fetcher: { ...fast, ca: fs.readFileSync(path.join(tmp, name + '.crt')) } });
    };
    r = await secure('other');
    ok('certificate for another name is reported, never bypassed', r.status === 'unreachable' && ids(r).join() === 'tls-invalid' && !r.pages.length, [r.status, r.error]);
    r = await secure('good');
    ok('certificate about to expire is reported', r.status === 'completed' && ids(r).includes('tls-expiring'), ids(r));
  }

  group('F. same findings as the E52KKCS fixture baseline');
  for (const [n, links] of [['demo-site-1', 5], ['demo-site-2', 4]]) {
    const p = path.join(__dirname, '../../fixtures', n + '.html');
    const a = analyzePage({ url: 'https://demo.example/', text: fs.readFileSync(p, 'utf8'), headers: { 'content-encoding': 'gzip' } });
    ok(`${n}: missing description and all ${links} outside links still found`, a.issues.some(i => i.rule === 'no-description') && a.links.length === links, [a.issues, a.links.length]);
  }

  const file = path.join(__dirname, 'sites.owned.json');
  const owned = JSON.parse(fs.readFileSync(file, 'utf8')).sites;
  const load = d => fs.readdirSync(d).filter(x => x.endsWith('.json')).map(x => JSON.parse(fs.readFileSync(path.join(d, x), 'utf8')));
  const judge = (label, rs) => {
    const p = problems(rs, owned);
    ok(`${label}: ${rs.length} sites, ${rs.reduce((a, r) => a + r.requests.length, 0)} requests, every promise kept`, rs.length > 0 && !p.length, p.slice(0, 8));
    const done = rs.filter(r => r.status === 'completed').length;
    ok(`${label}: at least 3 real sites checked end to end (${done})`, done >= 3);
  };
  group('G. saved results from the real sites');
  const root = path.join(__dirname, 'results');
  const days = fs.readdirSync(root).filter(d => /^\d{4}-/.test(d)).sort();
  ok('results are saved', days.length > 0);
  for (const d of days) judge(d, load(path.join(root, d)));
  if (days.length) {
    const base = load(path.join(root, days[days.length - 1]));
    const spoil = fn => { const c = structuredClone(base); fn(c.find(r => r.status === 'completed')); return problems(c, owned).length > 0; };
    ok('control: a POST in the log is caught', spoil(r => { r.requests[3].method = 'POST'; }));
    ok('control: another website in the log is caught', spoil(r => { r.requests[3].url = 'https://example.com/'; }));
    ok('control: two requests 400ms apart are caught', spoil(r => { r.requests[3].at = new Date(Date.parse(r.requests[2].at) + 400).toISOString(); }));
    ok('control: a finding without evidence is caught', spoil(r => { r.findings[0].instances = []; }));
  }

  group('H. the client report can use them');
  { const known = new Set(require('../client-report/lib/rules').RULES.map(x => x.id)); ok('every finding has its own advice in the report', Object.values(TO_REPORT).every(v => known.has(v)), Object.entries(TO_REPORT).filter(([, v]) => !known.has(v))); }
  ok('every finding id is mapped', Object.keys(RULES).every(k => k in TO_REPORT), Object.keys(RULES).filter(k => !(k in TO_REPORT)));
  const last = load(path.join(root, days[days.length - 1]));
  ok('the converted findings match the confirmed ones, one for one', last.every(r => toReportInput(r).findings.length === r.findings.filter(f => f.confidence === 'confirmed').reduce((a, f) => a + f.count, 0)));
  ok('"could not tell" is never shown as a pass', last.every(r => r.findings.filter(f => f.confidence !== 'confirmed').length === 0 || toReportInput(r).checks.some(c => c.status !== 'pass' && /structure|search/.test(c.id))));
  const builder = path.join(__dirname, '../client-report/build-report.js');
  if (fs.existsSync(builder)) {
    for (const r of last) {
      const i = path.join(tmp, r.site.id + '.in.json'), o = path.join(tmp, r.site.id + '.html');
      fs.writeFileSync(i, JSON.stringify(toReportInput(r)));
      const b = spawnSync(process.execPath, [builder, '--option', 'A', '--check', i, '--out', o], { encoding: 'utf8' });
      ok(`report built: ${b.stdout.trim().split(': ').pop()}`, b.status === 0 && fs.readFileSync(o, 'utf8').includes(r.site.name), b.stderr);
    }
  } else console.log('  skip pilot/client-report is not on this branch');

  if (process.argv.includes('--live')) {
    group('I. the real check, run now');
    const out = path.join(tmp, 'live');
    const p = spawnSync(process.execPath, [path.join(__dirname, 'check.js'), '--all', '--out', out], { encoding: 'utf8' });
    console.log(p.stdout.trim().replace(/^/gm, '       '));
    ok('the command exits cleanly', p.status === 0, p.stderr);
    judge('live', load(out));
  }

  servers.forEach(s => { s.closeAllConnections?.(); s.close(); });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${pass}/${pass + fail} pass`);
  process.exitCode = fail ? 1 : 0;
}
main().catch(e => { console.error(e); process.exitCode = 1; });
