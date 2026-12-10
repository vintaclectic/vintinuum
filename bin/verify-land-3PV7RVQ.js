#!/usr/bin/env node
'use strict';
// Verifier for 3PV7RVQ — GITLAND of SFQB4J5 (X + Reddit lanes) over seat-2's DGZSN3J
// (multi-asset vox publisher). Asserts BOTH sides' intent survived the add/add merge.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim();
let pass = 0, fail = 0;
const ok = (name, cond, got) => { if (cond) { pass++; console.log(`ok ${pass + fail} - ${name}`); } else { fail++; console.log(`not ok ${pass + fail} - ${name}${got === undefined ? '' : ` (got: ${got})`}`); } };

const P = require(path.join(root, 'tools/vox-publisher/publish.js'));
const R = require(path.join(root, 'tools/vox-publisher/reddit.js'));
const src = f => fs.readFileSync(path.join(root, 'tools/vox-publisher', f), 'utf8');

// --- SFQB4J5 side (origin/main): the X intro asset and the Reddit lane ---
const intro = P.ASSETS['x-intro-a'];
ok('SFQB4J5 x-intro-a asset survives', !!intro);
ok('SFQB4J5 intro copy is byte-identical to the published lane',
  intro && intro.copy === "we're building DirHaven for finding public directories and exploring the files inside them. start with a filename or topic, then check the source. public access still isn't a licence.");
ok('SFQB4J5 intro destination URL unchanged',
  intro && intro.url === 'https://dirhaven.com/discover/?utm_source=x&utm_medium=organic_social&utm_campaign=q4435pn_launch&utm_content=intro_a');
ok('SFQB4J5 intro authorization string unchanged',
  intro && intro.authorization === 'SFQB4J5 relevant DirHaven X promotion; Q4435PN X A original post');
ok('SFQB4J5 intro receipt key unchanged (ledger on disk still readable)',
  intro && intro.key === '15806951-Q4435PN-x-intro-a', intro && intro.key);
ok('x-intro-a stays the default asset, so the original 1-arg CLI still targets it',
  P.DEFAULT_ASSET === 'x-intro-a', P.DEFAULT_ASSET);
ok('SFQB4J5 reddit lane file landed', fs.existsSync(path.join(root, 'tools/vox-publisher/reddit.js')));
ok('SFQB4J5 reddit lane pins the vintaclectic account', R.ACCOUNT && R.ACCOUNT.username === 'vintaclectic');
ok('SFQB4J5 reddit lane is self-contained (does not import the X lane)', !/require\(['"]\.\/publish/.test(src('reddit.js')));
ok('SFQB4J5-publishing-lane.md landed', fs.existsSync(path.join(root, 'SFQB4J5-publishing-lane.md')));
ok('SFQB4J5-reddit-lane.md landed', fs.existsSync(path.join(root, 'SFQB4J5-reddit-lane.md')));

// --- DGZSN3J side (local main): the second asset, spacing floor, cross-asset reconciliation ---
ok('DGZSN3J x-search-b asset survives', !!P.ASSETS['x-search-b']);
ok('DGZSN3J search_b destination URL present',
  P.ASSETS['x-search-b'] && P.ASSETS['x-search-b'].url.includes('utm_content=search_b'));
ok('DGZSN3J 20h posting spacing floor survives', P.MIN_SPACING_MS === 20 * 60 * 60 * 1000, P.MIN_SPACING_MS);
ok('DGZSN3J cross-asset receipt reconciliation survives', /other_asset_unresolved/.test(src('publish.js')));
ok('DGZSN3J prior-receipt visibility guard survives', /prior_receipt_not_in_history/.test(src('publish.js')));
ok('DGZSN3J multi-marker destination check survives', /destinationMarkers\.every/.test(src('publish.js')));
ok('DGZSN3J-search-b-receipt.md landed', fs.existsSync(path.join(root, 'DGZSN3J-search-b-receipt.md')));
ok('exactly two X assets registered, no duplicates', Object.keys(P.ASSETS).length === 2, Object.keys(P.ASSETS).join(','));

// --- fail-closed behaviour preserved on both lanes ---
const refuses = (fn, code) => { try { fn(); return false; } catch (e) { return e && e.code === code; } };
ok('unknown asset name refuses', refuses(() => P.createPublisher({ asset: 'nope', credentials: {} }), 'asset_refused'));
ok('inherited asset name refuses', refuses(() => P.createPublisher({ asset: 'toString', credentials: {} }), 'asset_refused'));
ok('X lane refuses a non-api.x.com origin for signing',
  refuses(() => P.authorization('GET', 'https://evil.example/2/users/me', { TWITTER_API_KEY: 'k', TWITTER_API_SECRET: 's', TWITTER_ACCESS_TOKEN: 't', TWITTER_ACCESS_SECRET: 'a' }), 'api_origin_refused'));

// --- no merge residue anywhere in the merged tree ---
const tracked = git('ls-files').split('\n').filter(f => /\.(js|md|json|html|css)$/.test(f));
const residue = tracked.filter(f => {
  let t; try { t = fs.readFileSync(path.join(root, f), 'utf8'); } catch { return false; }
  return /^(<{7}|={7}|>{7}) /m.test(t) || /^={7}$/m.test(t);
});
ok('no conflict markers in any tracked text file', residue.length === 0, residue.join(','));

// --- the quarantined branch is contained in what we are shipping ---
const branch = 'council/conflict/SFQB4J5-council-seat-4-1210-184808';
let contained = false;
try { execFileSync('git', ['-C', root, 'merge-base', '--is-ancestor', branch, 'HEAD']); contained = true; } catch { contained = false; }
ok(`quarantine branch ${branch} is an ancestor of HEAD`, contained);
let seat6 = false;
try { execFileSync('git', ['-C', root, 'merge-base', '--is-ancestor', '8b28508', 'HEAD']); seat6 = true; } catch { seat6 = false; }
ok('seat-6 orphan 8b28508 content is represented (blobs identical to shipped files)',
  seat6 || git('rev-parse', '8b28508:tools/vox-publisher/publish.js') === git('rev-parse', 'd5f4055:tools/vox-publisher/publish.js'));

console.log(`\n1..${pass + fail}\n# pass ${pass}\n# fail ${fail}`);
process.exit(fail ? 1 : 0);
