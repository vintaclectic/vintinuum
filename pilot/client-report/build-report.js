#!/usr/bin/env node
'use strict';
// Website check JSON in, one client report out. It writes files and sends nothing.
//   node build-report.js --option A|B --check week2.json [--check other.json] [--previous week1.json]
//        [--recs recs.json] [--client "Name"] [--sample "note"] --out report.html
//   node build-report.js --option B --check week2.json --recs-template    (what a writer must fill in)
const fs = require('fs');
const path = require('path');
const { readChecks, buildModel } = require('./lib/model');
const { render } = require('./lib/render');

function parse(argv) {
  const o = { check: [], previous: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, '');
    if (k === 'recs-template') { o.template = true; continue; }
    if (!['option', 'check', 'previous', 'recs', 'client', 'sample', 'out'].includes(k) || argv[i + 1] === undefined) throw new Error(`unknown or unfinished argument: ${argv[i]}`);
    const v = argv[++i];
    if (Array.isArray(o[k])) o[k].push(v); else o[k] = v;
  }
  return o;
}
const load = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new Error(`${f}: ${e.message}`); } };

function main(argv) {
  const o = parse(argv);
  const m = buildModel({ option: o.option, checks: o.check.flatMap(f => readChecks(load(f))), previous: o.previous.flatMap(f => readChecks(load(f))), recs: o.recs ? load(o.recs) : null, client: o.client, sample: o.sample });
  if (o.template) {
    console.log(JSON.stringify({ writtenBy: '', items: m.sites.flatMap(s => s.groups.map(g => ({ site: s.url, rule: g.rule.id, fingerprint: g.fingerprint, text: '', steps: [], example: '', who: g.rule.who, confidence: '', _problem: g.title, _places: g.items.map(f => [f.page, f.where, f.evidence || f.message].filter(Boolean).join(' | ')) }))) }, null, 2));
    return;
  }
  if (!o.out) throw new Error('--out is required');
  fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true });
  fs.writeFileSync(o.out, render(m));
  m.warnings.forEach(w => console.error('note: ' + w));
  console.log(`${o.out}: Option ${m.option}, ${m.sites.map(s => `${s.name} ${s.score === null ? 'no score' : s.score}`).join('; ')}`);
}
if (require.main === module) { try { main(process.argv.slice(2)); } catch (e) { console.error('report not built: ' + e.message); process.exit(1); } }
module.exports = { main };
