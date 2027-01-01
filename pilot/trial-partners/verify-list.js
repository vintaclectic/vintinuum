'use strict';
/**
 * node verify-list.js          checks the saved list
 * node verify-list.js --live   also opens every source and contact page once (GET, one request a
 *                              second, robots.txt obeyed) and checks our quotes are really there
 */
const fs = require('fs'), path = require('path');
const { ranked, csv, COLS } = require('./build-list');
let pass = 0, fail = 0;
const ok = (v, m) => { v ? pass++ : (fail++, console.log('FAIL', m)); };
const parseCsv = t => { const rows = [[]]; let f = '', q = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ',') { rows.at(-1).push(f); f = ''; } else if (c === '\n') { rows.at(-1).push(f); f = ''; rows.push([]); } else f += c; } rows.pop(); return rows; };
const host = u => new URL(u).host.replace(/^www\./, '');
const personal = s => /[\w.+-]+@[\w-]+\.\w+|\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/.test(s);
const norm = s => s.replace(/&#8217;|&rsquo;|&#x27;|&#0?39;|’/g, "'").replace(/&amp;|&#0?38;/g, '&').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').toLowerCase();
const text = h => norm(h.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' '));

const list = ranked(), raw = fs.readFileSync(path.join(__dirname, 'trial-partners.csv'), 'utf8'), rows = parseCsv(raw);
ok(raw === csv(), 'the CSV is what build-list.js makes');
ok(rows.length - 1 >= 30, '30 or more rows'); ok(rows.every(r => r.length === COLS.length), 'every row has every column');
ok(rows.slice(1, 11).every((r, i) => r[0] === String(i + 1) && r[1] === 'yes') && rows.slice(11).every(r => r[1] === ''), 'a ranked top 10');
ok(new Set(list.map(c => host(c.site))).size === list.length, 'no business twice');
ok(!personal(raw), 'no email addresses or phone numbers');
ok(personal('a@b.co') && personal('330-555-0100') && !personal('2021-2027'), 'the personal-data check can fail');
for (const c of list) {
  for (const k of ['name', 'city', 'type', 'why', 'source', 'contact']) ok(c[k], `${c.name}: ${k}`);
  ok([c.source, c.contact].every(u => /^https:/.test(u) && host(u) === host(c.site)), `${c.name}: links are on its own site`);
}
const md = fs.readFileSync(path.join(__dirname, '../../7MXHMGN-trial-partners.md'), 'utf8');
for (const c of list.slice(0, 10)) ok(md.includes(`| ${c.rank} | [${c.name}](${c.site})`) && md.includes(c.source), `summary shows #${c.rank} ${c.name} with its source`);
ok(!personal(md), 'no email addresses or phone numbers in the summary');

const end = () => { console.log(`${pass}/${pass + fail} pass`); process.exit(fail ? 1 : 0); };
if (!process.argv.includes('--live')) end(); else (async () => {
  const { Fetcher } = require('../site-check/lib/fetcher');
  for (const c of list) {
    const f = new Fetcher({ scope: [{ host: host(c.site) }, { host: 'www.' + host(c.site) }], timeoutMs: 30000 }), pages = new Map();
    const get = async u => { if (!pages.has(u)) pages.set(u, await f.fetch('GET', u, { wantBody: true }).then(r => ({ status: r.status, text: text(r.text) }), e => ({ status: e.code || e.message, text: '' }))); return pages.get(u); };
    for (const [u, k] of [[c.source, 'source'], [c.contact, 'contact']]) { const r = await get(u); ok(r.status === 200, `${c.name}: ${k} page answers ${r.status} ${u}`); }
    for (const [q, u] of [[c.report, c.source], [c.checks, c.source], c.small, c.sites].filter(x => x && x[0])) ok((await get(u)).text.includes(norm(q)), `${c.name}: "${q}" on ${u}`);
    ok(!(await get(c.source)).text.includes('words that are on no page 7mxhmgn'), 'control');
    ok(f.log.every(r => r.method === 'GET'), `${c.name}: reads only`);
  }
  end();
})();
