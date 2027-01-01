'use strict';
// Report model in, one self-contained HTML file out: no scripts, no outside requests.
// Everything sits in normal flow. Nothing is positioned over anything else.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b64 = f => fs.readFileSync(path.join(ROOT, f)).toString('base64');
const day = iso => new Date(iso).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
const plural = (n, w, many) => `${n} ${n === 1 ? w : many || w + 's'}`;
const IMPACT = { high: 'Fix first', medium: 'Fix soon', low: 'When you can' };
const pagePath = u => { try { const x = new URL(u); return x.pathname + x.search === '/' ? 'Home page' : x.pathname + x.search; } catch { return String(u); } };
const clip = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
// A picture written into the page as data is pages of noise; show that it is there and move on.
const shown = t => clip(t.replace(/data:([\w/+.-]+)[^"]*/g, 'data:$1…'), 180);
const MARK = () => fs.readFileSync(path.join(ROOT, 'assets/venture-desk/favicon.svg'), 'utf8').trim();

/** The eye: 100 lashes round the score, one lit for every point. */
function eye(score) {
  let t = '';
  for (let i = 0; i < 100; i++) {
    const a = (i / 100) * 2 * Math.PI - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), lit = score !== null && i < score, r = lit ? 97 : 90;
    t += `<line class="${lit ? 'on' : 'off'}" x1="${(c * 78).toFixed(1)}" y1="${(s * 78).toFixed(1)}" x2="${(c * r).toFixed(1)}" y2="${(s * r).toFixed(1)}"/>`;
  }
  const label = score === null ? 'No score: the site could not be opened' : `Score ${score} out of 100`;
  return `<svg class="eye" viewBox="-100 -100 200 200" role="img" aria-label="${label}">${t}<text class="num" y="${score === null ? 8 : 16}"${score === null ? ' style="font-size:26px"' : ''}>${score === null ? 'No score' : score}</text>${score === null ? '' : '<text class="of" y="40">out of 100</text>'}</svg>`;
}

function verdict(s) {
  if (s.score === null) return 'We could not open this site, so there is no score this week.';
  if (!s.groups.length) return 'Nothing to fix this week.';
  const top = s.groups[0].title;
  const lead = s.score >= 90 ? 'In good shape.' : s.score >= 75 ? 'Mostly healthy.' : s.score >= 50 ? 'Needs some attention.' : 'Needs work.';
  return `${lead} Start here: ${/^[A-Z](?![A-Z])/.test(top) && !s.groups[0].rule.unknown ? top[0].toLowerCase() + top.slice(1) : top}.`;
}
function movement(s) {
  if (!s.before) return 'This is the first check, so there is nothing to compare it with yet.';
  const d = day(s.before.checkedAt);
  if (s.delta === null) return `We cannot compare this with ${d}, because one of the two checks could not open the site.`;
  return s.delta > 0 ? `Up ${plural(s.delta, 'point')} since ${d}, from ${s.beforeScore}.` : s.delta < 0 ? `Down ${plural(-s.delta, 'point')} since ${d}, from ${s.beforeScore}.` : `The same score as ${d}.`;
}

function changeList(title, items, empty, note) {
  // Same problem on the same page reads as one line with a count.
  const by = new Map();
  for (const f of items) { const k = f.rule.id; by.set(k, [...(by.get(k) || []), f]); }
  const li = [...by.values()].map(fs_ => `<li>${fs_.length} ${esc(fs_[0].rule.noun[fs_.length === 1 ? 0 : 1])}${fs_.some(f => f.pageIsNew) ? ' <small>(includes a page we did not check last time)</small>' : ''}</li>`).join('');
  return `<section class="change"><h4>${title} <b>${items.length}</b></h4>${li ? `<ul>${li}</ul>` : `<p>${empty}</p>`}${note && items.length ? `<p class="soft">${note}</p>` : ''}</section>`;
}
function changes(s) {
  if (!s.changes) return `<p>${movement(s)} Next week this part shows what was fixed, what is new and what is still open.</p>`;
  const c = s.changes;
  return `<div class="changes">${changeList('Fixed', c.fixed, 'Nothing was fixed this week.', '')}${changeList('New', c.fresh, 'No new problems.', '')}${changeList('Still open', c.open, 'Nothing left over.', '')}${c.unknown.length ? changeList('Not looked at again', c.unknown, '', 'We could not repeat these checks this week, so we are not calling them fixed.') : ''}</div>`;
}

function places(g) {
  const MAX = 12;
  const row = f => {
    const where = [pagePath(f.page), f.where].filter(Boolean).join(', ');
    return `<li>${esc(where)}${f.evidence ? `<code>${esc(shown(f.evidence))}</code>` : f.message && !g.rule.unknown ? `<span class="soft">${esc(clip(f.message, 180))}</span>` : ''}</li>`;
  }, list = items => `<ul>${items.map(row).join('')}</ul>`, rest = g.items.slice(MAX);
  return `<div class="where"><h5>Where</h5>${list(g.items.slice(0, MAX))}${rest.length ? `<details><summary>Show ${rest.length === 1 ? 'the last place' : `the other ${rest.length} places`}</summary>${list(rest)}</details>` : ''}</div>`;
}
function recommendation(g) {
  const r = g.rec; if (!r) return '';
  return `<div class="rec"><h5>What we recommend</h5>${r.text ? `<p>${esc(r.text)}</p>` : ''}<ol>${r.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>${r.example ? `<p class="soft">It should look like this:</p><pre>${esc(r.example)}</pre>` : ''}<p class="soft">Who can do it: ${esc(r.who || g.rule.who)}.${r.confidence ? ` How sure we are: ${esc(r.confidence.replace(/\.$/, ''))}.` : ''}</p></div>`;
}
function finding(g) {
  return `<li class="finding"><div class="head"><h4>${esc(g.title)}</h4><p class="tags"><span class="tag ${g.level}">${IMPACT[g.level]}</span><span class="pts">Worth ${plural(g.points, 'point')}</span></p></div><div class="body"><div class="say"><p>${esc(g.rule.why)}</p><p class="fix"><b>The fix:</b> ${esc(g.rule.fix)}</p>${recommendation(g)}</div>${places(g)}</div></li>`;
}
function checked(s) {
  const failed = s.pages.filter(p => p.error || p.status >= 400);
  const word = k => {
    if (k.status === 'skipped') return 'Not checked';
    const n = k.covers.length ? s.findings.filter(f => k.covers.includes(f.rule.id)).length : 0;
    return n ? plural(n, 'problem') : k.status === 'fail' ? 'Problem found' : 'No problems';
  };
  const rows = s.checks.map(k => `<li><span>${esc(k.label)}${k.note ? `<small>${esc(k.note)}</small>` : ''}</span><b class="${k.status}">${word(k)}</b></li>`).join('');
  const pages = s.pages.slice(0, 25).map(p => `<li><span>${esc(p.url)}</span><b>${p.error ? 'Did not open' : p.status >= 400 ? `Error ${esc(p.status)}` : 'Opened'}</b></li>`).join('');
  return `<div class="checked"><section><h4>Checks</h4><ul class="rows">${rows || '<li><span>The check did not list its steps.</span></li>'}</ul></section><section><h4>Pages</h4><ul class="rows">${pages}</ul>${s.pages.length > 25 ? `<p class="soft">And ${s.pages.length - 25} more pages.</p>` : ''}${failed.length ? '<p class="soft">Pages that did not open were not checked any further.</p>' : ''}</section></div>${s.limits.length ? `<ul class="limits">${s.limits.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}`;
}

function firstMoves(m) {
  const all = m.sites.filter(s => s.score !== null).flatMap(s => s.groups.map(g => ({ s, g })));
  const rank = { high: 0, medium: 1, low: 2 };
  const top = all.sort((a, b) => rank[a.g.level] - rank[b.g.level] || b.g.points - a.g.points || b.g.rule.rank - a.g.rule.rank).slice(0, 3);
  if (!top.length) return '';
  return `<section class="plan"><h2>If you only do ${top.length === 1 ? 'one thing' : `${['', '', 'two', 'three'][top.length]} things`} this week</h2><ol>${top.map(({ s, g }) => `<li><b>${esc(g.title)}</b>${m.sites.length > 1 ? ` on ${esc(s.name)}` : ''}. ${esc(g.rule.fix)} <span class="soft">This alone takes the score from ${s.score} to ${Math.min(100, s.score + g.points)}.</span></li>`).join('')}</ol></section>`;
}

function site(s, m, i) {
  const many = m.sites.length > 1, H = many ? 'h3' : 'h2';
  return `<article class="site" id="site-${i + 1}">
<header class="hero">${eye(s.score)}<div><${many ? 'h2' : 'h1'} class="name">${esc(s.name)}</${many ? 'h2' : 'h1'}><p class="url">${esc(s.url)}</p><p class="verdict">${esc(verdict(s))}</p><p class="move">${esc(movement(s))}</p></div></header>
${m.option === 'B' && !many ? firstMoves(m) : ''}
<section><${H}>What changed since last week</${H}>${changes(s)}</section>
<section><${H}>What to fix, biggest first</${H}>${s.groups.length ? `<ol class="findings">${s.groups.map(finding).join('')}</ol>` : `<p>${s.score === null ? 'We could not look this week.' : 'We found nothing to fix in the checks below.'}</p>`}</section>
<section><${H}>What we checked</${H}>${checked(s)}</section></article>`;
}

const CSS = () => `
@font-face{font-family:Anek;font-weight:400 700;font-stretch:75% 100%;src:url(data:font/woff2;base64,${b64('assets/fonts/anek-latin.woff2')}) format('woff2')}
:root{color-scheme:dark;--bg:#0d0b08;--raise:#17130c;--line:#3d3322;--ink:#f7eeda;--soft:#bfb193;--gold:#ffc22e;--hot:#ffe08a;--off:#4a3e29;--on-gold:#221500}
*{box-sizing:border-box;min-width:0;margin:0}
html{-webkit-text-size-adjust:100%}
body{background:var(--bg);color:var(--ink);font:400 18px/1.5 Anek,system-ui,sans-serif;overflow-wrap:anywhere}
.page{max-width:1120px;margin:0 auto;padding:clamp(18px,4vw,48px) clamp(16px,4vw,40px) 56px;display:grid;gap:clamp(36px,6vw,64px)}
h1,h2,h3,h4,h5{line-height:1.15;text-wrap:balance}p{max-width:68ch}ul,ol{padding:0;list-style:none}
.top{display:flex;flex-wrap:wrap;gap:12px 24px;justify-content:space-between;align-items:center;padding-bottom:16px;border-bottom:1px solid var(--line)}
.brand{display:flex;gap:12px;align-items:center;font-weight:600}.brand svg{width:40px;height:40px;flex:none}.top p:last-child{color:var(--soft)}
.sample{background:var(--raise);border:1px solid var(--gold);border-radius:8px;padding:12px 16px;max-width:none}
.title{font-size:clamp(34px,6vw,60px);font-weight:700;font-stretch:80%;letter-spacing:-.01em}
.site{display:grid;gap:clamp(34px,5vw,52px)}.site+.site{padding-top:clamp(36px,6vw,64px);border-top:2px solid var(--gold)}
.site>section,.plan,.all{display:grid;gap:18px}
.site h2:not(.name),.site h3,.plan h2,.foot h2{font-size:clamp(25px,3.6vw,34px);font-weight:600;font-stretch:85%}
.hero{display:grid;grid-template-columns:minmax(0,290px) minmax(0,1fr);gap:clamp(20px,5vw,60px);align-items:center}
.hero>div{display:grid;gap:10px}.name{font-size:clamp(34px,6vw,62px);font-weight:700;font-stretch:80%;letter-spacing:-.01em}
.url{color:var(--soft)}.verdict{font-size:clamp(20px,2.7vw,27px);line-height:1.3}.move{color:var(--gold);font-weight:600}
.eye{display:block;width:100%;max-width:290px;height:auto}.eye line{stroke-width:2.6;stroke-linecap:round}.on{stroke:var(--gold)}.off{stroke:var(--off)}
.eye text{text-anchor:middle;fill:var(--ink);font-family:Anek,system-ui,sans-serif}.num{font-size:66px;font-weight:700;font-stretch:80%}.of{font-size:15px;fill:var(--soft)!important}
.overview{display:grid;gap:0;border-top:1px solid var(--line)}.overview li{display:grid;grid-template-columns:72px minmax(0,1fr) minmax(0,1.3fr);gap:6px 20px;align-items:baseline;padding:16px 0;border-bottom:1px solid var(--line)}
.overview b{font-size:40px;line-height:1;font-stretch:80%;color:var(--gold)}.overview a{color:inherit;font-weight:600;font-size:21px;text-underline-offset:4px}.overview span{color:var(--soft)}
.plan{background:var(--raise);border-radius:14px;padding:clamp(18px,3.4vw,34px)}.plan ol{display:grid;gap:14px;counter-reset:n}.plan li{counter-increment:n;display:block;padding-left:34px;text-indent:-34px;max-width:76ch}.plan li::before{content:counter(n);display:inline-block;width:34px;text-indent:0;color:var(--gold);font-weight:700;font-size:22px;line-height:1}
.changes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:24px 32px}.change{display:grid;gap:8px;align-content:start;border-top:2px solid var(--gold);padding-top:12px}.change h4{font-size:20px;display:flex;justify-content:space-between;gap:12px}.change h4 b{color:var(--gold)}.change ul{display:grid;gap:6px}small{font-size:16px;color:var(--soft)}
.findings{display:grid}.finding{display:grid;gap:14px;padding:26px 0;border-top:1px solid var(--line)}.finding:last-child{border-bottom:1px solid var(--line)}
.head{display:flex;flex-wrap:wrap;gap:10px 24px;justify-content:space-between;align-items:center}.head h4{font-size:clamp(22px,2.8vw,27px);font-weight:600;flex:1 1 260px}
.tags{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}.tag{border-radius:99px;padding:4px 14px;border:1px solid var(--line);font-weight:600;font-size:16px;white-space:nowrap}.tag.high{background:var(--gold);border-color:var(--gold);color:var(--on-gold)}.tag.medium{border-color:var(--gold);color:var(--gold)}.pts{color:var(--soft);font-size:16px;white-space:nowrap}
.body{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:20px clamp(24px,4vw,52px);align-items:start}.say{display:grid;gap:12px}
h5{font-size:17px;font-weight:600;color:var(--gold)}.where,.rec{display:grid;gap:8px}.where ul{display:grid;gap:10px}.where li{display:grid;gap:3px}.where summary{cursor:pointer;padding:12px 0;min-height:44px;color:var(--gold)}
code,pre{font:14px/1.45 ui-monospace,Consolas,Menlo,monospace;color:var(--hot);overflow-wrap:anywhere}pre{white-space:break-spaces;background:var(--raise);border:1px solid var(--line);border-radius:8px;padding:12px 14px}
.rec{border-top:1px dashed var(--line);padding-top:14px;margin-top:4px}.rec ol{padding-left:24px;list-style:decimal;display:grid;gap:4px}.rec li::marker{color:var(--gold)}
.soft{color:var(--soft);font-size:16px}
.checked{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:28px clamp(24px,4vw,52px)}.checked section{display:grid;gap:8px;align-content:start}.checked h4{font-size:20px}.rows li{display:flex;justify-content:space-between;gap:6px 20px;align-items:baseline;padding:10px 0;border-top:1px solid var(--line)}.rows span{flex:1 1 auto}.rows b{flex:none;font-weight:600;color:var(--soft)}.rows b.fail{color:var(--gold)}.rows small{display:block}.limits{display:grid;gap:4px;color:var(--soft)}
.foot{display:grid;gap:12px;border-top:1px solid var(--line);padding-top:26px;color:var(--soft)}.foot h2{color:var(--ink)}
a:focus-visible{outline:3px solid var(--hot);outline-offset:3px}
@media(max-width:760px){.body{grid-template-columns:minmax(0,1fr)}.overview li{grid-template-columns:64px minmax(0,1fr)}.overview span{grid-column:2}}
@media(max-width:620px){.hero{grid-template-columns:minmax(0,1fr)}.eye{max-width:220px}}
@page{size:A4;margin:14mm}
@media print{details::details-content{content-visibility:visible;block-size:auto}:root{color-scheme:light;--bg:#fff;--raise:#faf5e8;--line:#d9cdb0;--ink:#1d1708;--soft:#5d5036;--gold:#8a5a00;--hot:#5c3c00;--off:#ddd3bd;--on-gold:#fff}
body{font-size:11pt}.page{max-width:none;padding:0;gap:26px}.site{gap:24px}.site>section,.checked,.checked section,.findings{display:block}.site>section>*+*,.checked section+section{margin-top:12px}.site+.site{break-before:page;border-top:0;padding-top:0}
.hero{grid-template-columns:170px minmax(0,1fr)}.body{grid-template-columns:minmax(0,1.35fr) minmax(0,1fr)}.finding{padding:16px 0}small,.soft,.tag,.pts,h5{font-size:10pt}code,pre{font-size:8.5pt}.changes{grid-template-columns:repeat(3,minmax(0,1fr))}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}h1,h2,h3,h4,h5,.head{break-after:avoid}.change,.where li,.rec li,.rows li,.plan,pre,.hero,.foot{break-inside:avoid}}`;

function render(m) {
  const many = m.sites.length > 1;
  const first = m.sites[0], written = [...new Set(m.sites.flatMap(s => s.groups.map(g => g.rec && g.rec.writtenBy).filter(Boolean)))];
  const title = many ? `${m.client || plural(m.sites.length, 'site')}, week of ${day(m.checkedAt)}` : `${first.name}, week of ${day(m.checkedAt)}`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'">
<title>Website check: ${esc(title)}</title><link rel="icon" href="data:image/svg+xml;base64,${Buffer.from(MARK()).toString('base64')}">
<style>${CSS()}</style></head><body data-option="${m.option}"><main class="page">
<div class="top"><p class="brand">${MARK().replace('<svg', '<svg aria-hidden="true"')}<span>Vintinuum website check</span></p><p>${esc(m.plan.name)}, ${day(m.checkedAt)}</p></div>
${m.sample ? `<p class="sample"><b>Sample.</b> ${esc(m.sample)}</p>` : ''}
${many ? `<section class="all"><h1 class="title">${esc(m.client ? `${m.client}: your sites this week` : 'Your sites this week')}</h1><ul class="overview">${m.sites.map((s, i) => `<li><b>${s.score === null ? '?' : s.score}</b><a href="#site-${i + 1}">${esc(s.name)}</a><span>${esc(movement(s))}</span></li>`).join('')}</ul></section>${m.option === 'B' ? firstMoves(m) : ''}` : ''}
${m.sites.map((s, i) => site(s, m, i)).join('\n')}
<footer class="foot"><h2>How to read this</h2>
<p>The score starts at 100. A "fix first" problem takes off 12 points, plus 3 for each repeat, up to 24. A "fix soon" problem takes off 6, plus 2 for each repeat, up to 12. A "when you can" problem takes off 2, plus 1 for each repeat, up to 4. It covers only the checks listed above.</p>
<p>We only read your public pages. We changed nothing on your site. This is not a security test, and it does not watch your site between checks.</p>
${written.length ? `<p>The recommendations were written by AI (${esc(written.join(', '))}) from the findings in this report. Read them over before you change anything.</p>` : m.option === 'B' ? '<p>The recommendations come from our standard rulebook. Read them over before you change anything.</p>' : ''}
<p>This report is private to you. To keep a copy, print it and choose "Save as PDF".</p></footer>
</main></body></html>
`;
}
module.exports = { render, esc };
