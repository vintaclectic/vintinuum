#!/usr/bin/env node
/**
 * verify-gitland-FBN6XYM.js — proves the XV67NVF quarantine branch actually LANDED
 * on main, and that each of the two conflicts kept BOTH sides' intent rather than
 * one side winning by default.
 *
 * The conflict: council/conflict/XV67NVF-council-seat-2-1202-100644 vs main.
 *   - WORLD_SPEC.md  §8: main and the branch wrote the SAME snapshot-retention rule
 *                        in two phrasings, each carrying facts the other lacked.
 *   - COUNCIL_LOG.md    : both sides appended the SAME QACME5Q 2026-11-20 entry —
 *                        main's abbreviated + annotated + hashed, the branch's full
 *                        evidence but hashed "this commit".
 *
 * Usage:
 *   node scripts/verify-gitland-FBN6XYM.js            # hermetic (git + working tree)
 *   node scripts/verify-gitland-FBN6XYM.js --live      # also fetch vintinuum.com
 *   node scripts/verify-gitland-FBN6XYM.js --control-oursonly
 *   node scripts/verify-gitland-FBN6XYM.js --control-theirsonly
 *
 * The two controls re-run every check against the one-sided resolutions this merge
 * was supposed to avoid; both must come back RED with distinct failure sets, or the
 * harness is not measuring "both sides" at all.
 */
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const REPO = path.resolve(__dirname, '..');
const BRANCH = 'council/conflict/XV67NVF-council-seat-2-1202-100644';
const MERGE = '086724e855b39317841a72fb8c116a8918f8aa1f';
const MAIN_PARENT = 'd8e0bed9760bb342930bebda48e26869a4fe7835';
const BRANCH_PARENT = '732ed980c8027daaadc2ae9536e067a8a64980f0';
const LIVE = 'https://vintinuum.com';

const args = process.argv.slice(2);
const live = args.includes('--live');
const control = args.find(a => a.startsWith('--control-'));

let pass = 0;
const fails = [];
function ok(name, cond, got) {
  if (cond) { pass++; console.log(`  \x1b[32m✓\x1b[0m ${name}`); }
  else { fails.push(name); console.log(`  \x1b[31m✗\x1b[0m ${name}${got === undefined ? '' : ` — got ${JSON.stringify(got)}`}`); }
}
function git(...a) {
  try { return execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }).trim(); }
  catch (e) { return `__GIT_ERR__ ${e.message}`; }
}
function show(rev, file) { return git('show', `${rev}:${file}`); }

// --- the text under test. The controls swap in the one-sided resolutions. ---
function worldSpecLine() {
  if (control === '--control-oursonly') return show(MAIN_PARENT, 'WORLD_SPEC.md');
  if (control === '--control-theirsonly') return show(BRANCH_PARENT, 'WORLD_SPEC.md');
  return fs.readFileSync(path.join(REPO, 'WORLD_SPEC.md'), 'utf8');
}
function councilLog() {
  if (control === '--control-oursonly') return show(MAIN_PARENT, 'COUNCIL_LOG.md');
  if (control === '--control-theirsonly') return show(BRANCH_PARENT, 'COUNCIL_LOG.md');
  return fs.readFileSync(path.join(REPO, 'COUNCIL_LOG.md'), 'utf8');
}

console.log(`\n=== GITLAND FBN6XYM${control ? ` [${control}]` : ''} — did XV67NVF land, with both sides kept? ===\n`);

// GROUP A — the branch is genuinely in main's history (a landing, not a rewrite)
console.log('=== GROUP A: LANDED — the quarantine branch is an ancestor of main ===');
const ancestorExit = (() => {
  try { execFileSync('git', ['-C', REPO, 'merge-base', '--is-ancestor', BRANCH_PARENT, 'origin/main']); return 0; }
  catch (e) { return e.status; }
})();
ok('branch tip is an ancestor of origin/main', ancestorExit === 0, ancestorExit);
const parents = git('log', '-1', '--format=%P', MERGE).split(/\s+/);
ok('merge commit has TWO parents (--no-ff, history preserved)', parents.length === 2, parents.length);
ok('parent 1 is the old main', parents[0] === MAIN_PARENT, parents[0]);
ok('parent 2 is the quarantine branch tip', parents[1] === BRANCH_PARENT, parents[1]);
ok('merge commit is reachable from origin/main', git('merge-base', '--is-ancestor', MERGE, 'origin/main') === '', true);
ok('no conflict branch left behind locally', !git('branch', '--list', BRANCH).includes(BRANCH));

// GROUP B — no conflict residue anywhere in the merged tree
console.log('\n=== GROUP B: CLEAN — no conflict markers survived ===');
const tracked = git('ls-tree', '-r', '--name-only', MERGE).split('\n').filter(Boolean);
const textish = tracked.filter(f => /\.(md|js|html|css|json|sh|txt)$/i.test(f));
let markerFiles = [];
for (const f of textish) {
  const body = show(MERGE, f);
  if (/^(<{7} |={7}$|>{7} )/m.test(body)) markerFiles.push(f);
}
ok(`zero conflict markers across ${textish.length} text files in the merged tree`, markerFiles.length === 0, markerFiles);

// GROUP C — WORLD_SPEC kept BOTH sides' facts
console.log('\n=== GROUP C: WORLD_SPEC — every fact from BOTH sides survived ===');
const spec = worldSpecLine();
const OURS_FACTS = [
  ['the per-host override is named', 'WORLD_SNAPSHOT_KEEP'],
  ["it lives in the host's own gitignored .env", "host's own `.env`"],
  ['never in the shared ecosystem config', 'never in the shared ecosystem config'],
  ['unset/invalid falls back to 14', 'falls back to 14'],
  ["brain-srv's disk is described", '150G disk, shared with a DirHaven replica and db-backups'],
  ['the 8GB target main measured', '8GB'],
];
const THEIRS_FACTS = [
  ['the per-snapshot size the branch measured', 'about 2GB each'],
  ['the 27GB the branch measured', '27GB'],
  ['the value brain-srv actually runs', '`WORLD_SNAPSHOT_KEEP=4`'],
  ['a disk-constrained host sets its own count', 'disk-constrained host'],
];
for (const [name, needle] of OURS_FACTS) ok(`main's fact kept: ${name}`, spec.includes(needle), needle);
for (const [name, needle] of THEIRS_FACTS) ok(`branch's fact kept: ${name}`, spec.includes(needle), needle);
ok('the pre-conflict sentence is gone (not both pasted in)', !/keep 14\. Rewinding/.test(spec));
ok('the rule is stated exactly once', (spec.match(/WORLD_SNAPSHOT_KEEP/g) || []).length <= 2, (spec.match(/WORLD_SNAPSHOT_KEEP/g) || []).length);

// GROUP D — COUNCIL_LOG folded the duplicate entry instead of double-appending
console.log('\n=== GROUP D: COUNCIL_LOG — one QACME5Q entry carrying both sides ===');
const log = councilLog();
const qLines = log.split('\n').filter(l => l.includes('QACME5Q Every .dv-sheet yields both bottom corners'));
ok('exactly ONE QACME5Q entry (the duplicate was folded, not appended)', qLines.length === 1, qLines.length);
const q = qLines[0] || '';
ok("main's 'logged late' annotation kept", q.includes('logged late'), false);
ok("main's real commit hash kept (council/seat-2 d59f1c3)", q.includes('council/seat-2 d59f1c3'));
ok("the branch's placeholder hash 'this commit' is resolved in that entry", !/\| this commit \|/.test(q));
ok("the branch's measured defect evidence kept (the 97x44 overlap)", q.includes('97x44 overlap'));
ok("the branch's hermetic tally kept (506/506)", q.includes('506/506'));
ok("the branch's negative controls kept (--control-nodock)", q.includes('--control-nodock'));
ok('the entry is far richer than the abbreviated side (>4000 chars)', q.length > 4000, q.length);
// main's other twelve appended lines must all have survived the resolution
const MAIN_OTHER = ['R5TVS9R Decision Cortex part 2', 'PPE5GNM Mercatus trading shard', '4KNDD4T',
  'broker-not-linked pill was dead code', 'Link Robinhood UI', 'MM4ZB5B install + transcript-sync',
  'DOCTRINE.md final', 'NSFW dirs in main search', 'drag-to-scroll everywhere',
  'board OOM crash loop fixed', 'XV67NVF'];
for (const needle of MAIN_OTHER) ok(`main's own appended entry survived: ${needle.slice(0, 38)}`, log.includes(needle), needle);

// GROUP E — the branch's new files landed whole
console.log('\n=== GROUP E: NEW FILES — the branch\'s artifacts landed byte-identical ===');
for (const f of ['FINDING-F669Q5U-audit-anonymization.md', 'test-audit-anonymization.js']) {
  const onMerge = show(MERGE, f);
  const onBranch = show(BRANCH_PARENT, f);
  ok(`${f} landed`, !onMerge.startsWith('__GIT_ERR__'));
  ok(`${f} byte-identical to the branch's copy`, onMerge === onBranch);
}
const pulse = 'scripts/verify-world-pulse-FVBRSP7.js';
ok(`${pulse} was already identical on main (merge was a no-op there)`,
  show(MAIN_PARENT, pulse) === show(BRANCH_PARENT, pulse));

// GROUP F — live: the public origin serves the merged bytes
if (live) {
  console.log('\n=== GROUP F: LIVE — vintinuum.com serves the merged bytes ===');
  const crypto = require('crypto');
  const https = require('https');
  const get = (url) => new Promise((res, rej) => {
    https.get(url, r => { const c = []; r.on('data', d => c.push(d)); r.on('end', () => res({ status: r.statusCode, body: Buffer.concat(c) })); }).on('error', rej);
  });
  const md5 = b => crypto.createHash('md5').update(b).digest('hex');
  return (async () => {
    for (const f of ['WORLD_SPEC.md', 'COUNCIL_LOG.md', 'FINDING-F669Q5U-audit-anonymization.md', 'test-audit-anonymization.js']) {
      const want = md5(execFileSync('git', ['-C', REPO, 'show', `${MERGE}:${f}`], { encoding: 'buffer' }));
      const r = await get(`${LIVE}/${f}`);
      ok(`${f}: live HTTP 200`, r.status === 200, r.status);
      ok(`${f}: live md5 == merged md5`, md5(r.body) === want, { live: md5(r.body), want });
    }
    finish();
  })();
}
finish();

function finish() {
  console.log(`\n\x1b[1m${pass} pass, ${fails.length} fail\x1b[0m`);
  if (fails.length) { console.log('FAILED: ' + fails.join(' | ')); process.exit(1); }
  console.log('\x1b[32m✓ XV67NVF landed on main with both sides of both conflicts intact.\x1b[0m');
}
