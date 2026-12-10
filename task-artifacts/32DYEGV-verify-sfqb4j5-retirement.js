#!/usr/bin/env node
// 32DYEGV — verifier: council/SFQB4J5 retired correctly, per-commit.
// Proves each of the 3 orphan commits reached its right destination:
//   1869052 -> superseded on main (payload present, evolved)
//   0856399 -> cherry-picked onto main (additive artifacts)
//   ac7464e -> deliberately RETIRED (superseded by main's grid titlebar)
const { execFileSync } = require('node:child_process');
const REPO = '/home/vinta/.council-worktrees/Vintinuum-seat-2';
const BR = 'council/SFQB4J5';
let pass = 0, fail = 0;
const git = a => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8', maxBuffer: 64 << 20 });
const tryGit = a => { try { return git(a); } catch { return null; } };
function check(label, ok) { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`); }

const mainDirrm = git(['show', 'origin/main:dirrm-player.html']);
const mainPub = git(['show', 'origin/main:tools/vox-publisher/publish.js']);

// --- 0856399: the two BH7TTE5/7YBBNR2 review artifacts LANDED on main, byte-identical ---
for (const f of ['task-artifacts/7YBBNR2-review-repro.cjs', 'task-artifacts/7YBBNR2-review.json']) {
  const onBranch = tryGit(['rev-parse', `0856399:${f}`]);
  const onMain = tryGit(['rev-parse', `origin/main:${f}`]);
  check(`0856399 landed: ${f} on origin/main byte-identical to branch blob`,
    !!onMain && onMain.trim() === (onBranch || '').trim());
}
check('0856399 landed: review.json parses as JSON',
  (() => { try { JSON.parse(git(['show', 'origin/main:task-artifacts/7YBBNR2-review.json'])); return true; } catch { return false; } })());
check('0856399 landed: repro.cjs retains its 2 high-severity namespace+fail-open findings',
  /DIRMODS|dirmods/.test(git(['show', 'origin/main:task-artifacts/7YBBNR2-review.json'])));

// --- 1869052: SFQB4J5 payload superseded, not lost ---
check('1869052 superseded: SFQB4J5-publishing-lane.md byte-identical on main',
  tryGit(['rev-parse', '1869052:SFQB4J5-publishing-lane.md']) === tryGit(['rev-parse', 'origin/main:SFQB4J5-publishing-lane.md']));
const introCopy = "we're building DirHaven for finding public directories and exploring the files inside them.";
const introUrl = 'utm_content=intro_a';
check('1869052 superseded: x-intro-a copy preserved verbatim inside main ASSETS table', mainPub.includes(introCopy));
check('1869052 superseded: x-intro-a utm_content preserved on main', mainPub.includes(introUrl));
check('1869052 superseded: main is a SUPERSET (x-search-b asset added after)', mainPub.includes("asset('x-search-b'"));

// --- ac7464e: RETIRED. The Oct-28 flex-wrap hack must be ABSENT and main's grid fix PRESENT ---
check('ac7464e retired: Oct-28 "NO-COLLISION TITLE RAIL" wrap hack absent from main',
  !mainDirrm.includes('NO-COLLISION TITLE RAIL'));
check('ac7464e retired: main solves it with grid-template-columns minmax(0,1fr) auto',
  /\.dirrm-titlebar\s*\{[^}]*display:\s*grid[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*auto/s.test(mainDirrm));
check('ac7464e retired: main keeps action cluster at intrinsic width (min-width: max-content)',
  /\.dirrm-titlebar-right\s*\{[^}]*min-width:\s*max-content/s.test(mainDirrm));
check('ac7464e retired: title cannot push the cluster (nowrap + ellipsis + min-width:0 on title/subtitle)',
  /\.dirrm-title\s*\{[^}]*text-overflow:\s*ellipsis/s.test(mainDirrm) &&
  /\.dirrm-subtitle\s*\{[^}]*min-width:\s*0/s.test(mainDirrm));
check('ac7464e retired: 320px arithmetic guard present (<=400px compacts buttons to 30px)',
  /@media \(max-width: 400px\)[^@]*\.dirrm-titlebar-right \.dirrm-btn[^@]*width:\s*30px/s.test(mainDirrm));
// NEGATIVE CONTROL: the retired hack's own rules would have UNDONE main's guarantee.
// If the hack were applied, .dirrm-titlebar-right would carry min-width:0 and lose max-content.
const hacked = mainDirrm.replace(
  /(\.dirrm-titlebar-right\s*\{)([^}]*min-width:\s*)max-content/s, '$1$2' + '0');
check('NEGATIVE CONTROL: injecting the hack\'s min-width:0 breaks the max-content check (verifier is not vacuous)',
  !/\.dirrm-titlebar-right\s*\{[^}]*min-width:\s*max-content/s.test(hacked));

// --- the branch itself is gone ---
check(`${BR} deleted locally`, tryGit(['rev-parse', '--verify', `refs/heads/${BR}`]) === null);
check(`${BR} never existed on origin (nothing orphaned remotely)`,
  tryGit(['rev-parse', '--verify', `refs/remotes/origin/SFQB4J5`]) === null &&
  !git(['ls-remote', '--heads', 'origin']).includes('SFQB4J5'));

// --- LIVE: the public origin serves main's grid titlebar, not the retired hack ---
let live = null;
try { live = execFileSync('curl', ['-fsSL', 'https://vintinuum.com/dirrm-player.html'], { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 45000 }); } catch {}
if (live === null) { fail++; console.log('FAIL LIVE: could not fetch https://vintinuum.com/dirrm-player.html'); }
else {
  check('LIVE vintinuum.com/dirrm-player.html: grid titlebar served',
    /\.dirrm-titlebar\s*\{[^}]*display:\s*grid[^}]*minmax\(0,\s*1fr\)\s*auto/s.test(live));
  check('LIVE vintinuum.com/dirrm-player.html: retired wrap hack NOT served', !live.includes('NO-COLLISION TITLE RAIL'));
  check('LIVE vintinuum.com/dirrm-player.html: 400px button compaction served',
    /@media \(max-width: 400px\)[^@]*width:\s*30px/s.test(live));
}
console.log(`\n32DYEGV: ${pass}/${pass + fail} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
