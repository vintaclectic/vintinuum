#!/usr/bin/env node
'use strict';
// The 5-partner trial from the command line. See README.md. It writes files. It sends nothing and charges nothing.
const fs = require('fs');
const { Trial } = require('./lib/trial');
const { checkSite } = require('../site-check/check');
const { writeRecs } = require('./lib/writer');
const intake = require('../website-check/lib/intake');
const agreement = require('../website-check/lib/agreement');
const USE = `usage: trial.js <command>
  status                                                        what is waiting for you
  go --words "<Vinta's answer>" --name "<who signs>" --on 2027-01-04
  requests                                                      people who used the form
  agreement --business "..." --option B --sites a.com,b.com --start 2027-01-11 --out file.html
  enroll --request WC-1234ABCD --option B --start 2027-01-11 --signed yes [--sites a.com,b.com] [--contact Sam] [--stack WordPress]
  enroll --business "..." --email sam@a.com --sites a.com --option A --start 2027-01-11 --signed yes
  baseline P1 --minutes 45 [--tools "..."] [--pain "..."]       how they report today
  run                                                           do every check that is due; safe to start daily
  sent P1 1                                                     you sent week 1 to P1
  answers P1 1 --used 1 --accepted 5 --support 20 [--ttfa 35] [--note "..."]   or: answers P1 1 --none [--support 5]
  decide P1 --pay 1 --option B     or: decide P1 --pay 0 --reason "..."
  stop P1 --reason "..."           they want out; checks stop now
  forget P1                        delete everything that names them
  evaluate                         the packet's gates`;
const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function agreementPage({ business, option, sites, start }) {
  const text = agreement.html().replace(/\[Partner name \/ agency\]/g, esc(business)).replace(/\[start date\]/g, esc(start)), what = option === 'A' ? 'Report only' : 'Report and recommendations';
  if (/\[[A-Za-z]/.test(text)) throw new Error('the agreement still has a blank');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Partner agreement, Vintinuum website check</title>
<style>body{font:17px/1.55 Georgia,serif;max-width:42em;margin:0 auto;padding:24px 20px;color:#1b1710;background:#fff}h1,h3{line-height:1.25}li{margin:.4em 0}table{border-collapse:collapse;width:100%}td,th{border:1px solid #998;padding:8px;text-align:left;overflow-wrap:anywhere}.sign{margin-top:2.5em}</style>
<h1>Partner agreement: website check, 4-week trial</h1>${text}<h3>Sites in the trial</h3><table><tr><th>Website</th><th>What you get</th></tr>${sites.map(x => `<tr><td>${esc(x)}</td><td>${what}</td></tr>`).join('')}</table>
<p class="sign">Vintinuum: ______________________ Date: ____________</p><p class="sign">${esc(business)}: ______________________ Date: ____________</p><p>Text version ${agreement.version()}</p></html>\n`;
}

async function main([cmd, ...rest]) {
  const o = {}, at = [];
  for (let i = 0; i < rest.length; i++) { if (!rest[i].startsWith('--')) at.push(rest[i]); else if (rest[i] === '--none') o.none = true; else { if (rest[i + 1] === undefined) throw new Error(`${rest[i]} needs a value`); o[rest[i].slice(2)] = rest[++i]; } }
  const t = new Trial({ check: checkSite, write: writeRecs, log: console.log }), show = x => console.log(JSON.stringify(x, null, 2)), sites = o.sites ? o.sites.split(',').map(x => x.trim()).filter(Boolean) : [];
  const store = process.env.WEBSITE_CHECK_STORE || intake.DEFAULT_STORE;
  if (cmd === 'status') { const go = t.load().go; console.log(go ? `Vinta's go: "${go.words}" (${go.decidedOn})` : "Vinta's go is not on record. Only Vinta's own sites can be used."); for (const p of t.status()) { console.log(`\n${p.id} ${p.business}, option ${p.option}, ${p.status}, week ${p.week}`); p.todo.forEach(x => console.log(`  ${x}`)); } }
  else if (cmd === 'go') show(t.go({ words: o.words, name: o.name, decidedOn: o.on }));
  else if (cmd === 'requests') intake.list(store).forEach(r => console.log(`${r.ref}  ${r.business}  ${r.site}  ${r.email}`));
  else if (cmd === 'agreement') { if (!o.business || !sites.length || !o.start || !o.out || !['A', 'B'].includes(o.option)) throw new Error('agreement needs --business, --option A or B, --sites, --start and --out'); fs.writeFileSync(o.out, agreementPage({ ...o, sites }), { mode: 0o600 }); console.log(o.out); }
  else if (cmd === 'enroll') {
    if (o.signed !== 'yes') throw new Error('add --signed yes once you hold the signed agreement');
    let request;
    if (o.request) { request = intake.list(store).find(r => r.ref === o.request); if (!request) throw new Error(`no request ${o.request}`); }
    else request = { business: o.business, email: o.email, site: sites[0], consent: { given: true, agreement: agreement.version() } };
    show(t.enroll({ request, sites, signed: true, option: o.option, start: o.start, contact: o.contact, stack: o.stack }));
  }
  else if (cmd === 'baseline') show(t.baseline(at[0], o));
  else if (cmd === 'run') { const r = await t.run(); console.log(`${r.done.length} done, ${r.failed.length} failed`); if (r.failed.length) process.exitCode = 1; }
  else if (cmd === 'sent') show(t.sent(at[0], +at[1]));
  else if (cmd === 'answers') show(t.answers(at[0], +at[1], o));
  else if (cmd === 'decide') show(t.decide(at[0], o));
  else if (cmd === 'stop') show(t.stop(at[0], o));
  else if (cmd === 'forget') {
    const p = t.partner(t.load(), at[0]); if (p.status === 'active') throw new Error(`${at[0]} is still active: stop it first`);
    const mine = intake.list(store).filter(r => r.ref === p.ref || (p.email && r.email.toLowerCase() === p.email.toLowerCase()));
    mine.forEach(r => { intake.remove(r.ref, store); console.log(`form request ${r.ref} deleted`); });
    t.forget(at[0]); console.log(`${at[0]}: everything that names them is deleted`);
  }
  else if (cmd === 'evaluate') show(t.evaluate());
  else { console.log(USE); process.exitCode = cmd ? 1 : 0; }
}
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(`not done: ${e.message}`); process.exitCode = 1; });
module.exports = { agreementPage };
