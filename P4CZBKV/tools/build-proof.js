#!/usr/bin/env node
// Turns the recorded test results into one proof page per ticket. Look taken from the client report (6M8DX2W). usage: build-proof.js
const fs = require('fs'), path = require('path'), cp = require('child_process'); const D = path.resolve(__dirname, '..'); const rd = (f) => fs.readFileSync(path.join(D, f), 'utf8');
const git = (f) => cp.execFileSync('git', ['-C', D, 'show', 'origin/pilot/6M8DX2W-client-report:' + f], { maxBuffer: 1e8 });
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MARK = git('assets/venture-desk/favicon.svg').toString().trim(), FONT = git('assets/fonts/anek-latin.woff2').toString('base64');
const T = JSON.parse(rd('proof-data.json'));
const CSS = `@font-face{font-family:Anek;font-weight:400 700;font-stretch:75% 100%;src:url(data:font/woff2;base64,${FONT}) format('woff2')}
:root{color-scheme:dark;--bg:#0d0b08;--raise:#17130c;--line:#3d3322;--ink:#f7eeda;--soft:#bfb193;--gold:#ffc22e;--hot:#ffe08a}
*{box-sizing:border-box;min-width:0;margin:0}html{-webkit-text-size-adjust:100%}body{background:var(--bg);color:var(--ink);font:400 18px/1.5 Anek,system-ui,sans-serif;overflow-wrap:anywhere}
.page{max-width:1080px;margin:0 auto;padding:clamp(18px,4vw,44px) clamp(16px,4vw,40px) 48px;display:grid;gap:clamp(30px,5vw,48px)}
h1,h2,h3{line-height:1.15;text-wrap:balance}p,li{max-width:70ch}ul,ol{padding:0;list-style:none}section{display:grid;gap:14px}
.top{display:flex;flex-wrap:wrap;gap:10px 24px;justify-content:space-between;align-items:center;padding-bottom:14px;border-bottom:1px solid var(--line)}.brand{display:flex;gap:12px;align-items:center;font-weight:600}.brand svg{width:36px;height:36px;flex:none}.soft,.top p:last-child{color:var(--soft)}
h1{font-size:clamp(32px,5.4vw,54px);font-weight:700;font-stretch:80%;letter-spacing:-.01em}h2{font-size:clamp(23px,3.2vw,30px);font-weight:600;font-stretch:85%}h3{font-size:18px;font-weight:600;color:var(--gold)}
.lead{font-size:clamp(19px,2.4vw,23px);line-height:1.35}.state{justify-self:start;border-radius:99px;padding:4px 16px;font-weight:700;background:var(--gold);color:#221500}.state.no{background:none;border:1px solid var(--gold);color:var(--gold)}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px clamp(14px,3vw,28px)}.pair.phone{max-width:620px}figure{display:grid;gap:8px;align-content:start}figcaption{font-size:16px;color:var(--soft)}figcaption b{display:block;font-size:18px;color:var(--ink)}img{display:block;width:100%;height:auto;border:1px solid var(--line)}
.rows li{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 20px;padding:10px 0;border-top:1px solid var(--line);max-width:none}.rows span{flex:1 1 300px;max-width:62ch}.rows b{flex:0 1 auto;color:var(--gold);font-weight:600}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));gap:30px clamp(24px,4vw,48px)}.two>div{display:grid;gap:12px;align-content:start}
ol.n{display:grid;gap:8px;padding-left:26px;list-style:decimal}ol.n li::marker{color:var(--gold);font-weight:700}pre{font:14px/1.5 ui-monospace,Consolas,Menlo,monospace;color:var(--hot);background:var(--raise);border:1px solid var(--line);border-radius:8px;padding:12px 14px;white-space:pre-wrap;overflow-wrap:anywhere}
.foot{border-top:1px solid var(--line);padding-top:20px;color:var(--soft);font-size:16px}
@media(max-width:560px){.pair:not(.phone){grid-template-columns:minmax(0,1fr)}}
@page{size:A4;margin:12mm}@media print{:root{color-scheme:light;--bg:#fff;--raise:#faf5e8;--line:#d9cdb0;--ink:#1d1708;--soft:#5d5036;--gold:#8a5a00;--hot:#5c3c00}body{font-size:10.5pt}.page{max-width:none;padding:0;gap:18px}.state{color:#fff}pre{font-size:8.5pt}figure,.rows li,pre{break-inside:avoid}h2,h3{break-after:avoid}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;
const img = (f, alt) => `<img src="data:image/jpeg;base64,${fs.readFileSync(path.join(D, 'proof/shots', f)).toString('base64')}" alt="${esc(alt)}">`;
const pair = (n, kind, t) => `<div class="pair ${kind}">${['before', 'after'].map((w) => `<figure><figcaption><b>${w === 'before' ? 'Before' : 'After'}${kind === 'phone' ? ', on a phone' : ''}</b>${esc(t[w])}</figcaption>${img(`T${n}-${w}-${kind}.jpg`, `${w}: ${t[w]}`)}</figure>`).join('')}</div>`;
for (const [n, t] of Object.entries(T)) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Proof of fix, ticket ${n}: ${esc(t.title)}</title><link rel="icon" href="data:image/svg+xml;base64,${Buffer.from(MARK).toString('base64')}"><style>${CSS}</style></head><body><main class="page">
<div class="top"><p class="brand">${MARK.replace('<svg', '<svg aria-hidden="true"')}<span>Proof of fix</span></p><p>Ticket ${n}, practice site, January 1, 2027</p></div>
<section><p class="state ${t.fixed ? '' : 'no'}">${t.fixed ? 'Fixed' : 'Not fixed'}</p><h1>${esc(t.title)}</h1><p class="lead">${esc(t.lead)}</p><p class="soft">Fixed means: ${esc(t.means)}</p></section>
<section><h2>Before and after</h2>${pair(n, 'desktop', t)}${t.phone ? pair(n, 'phone', t) : ''}</section>
<section><h2>What we tested</h2><ul class="rows">${t.tests.map(([a, b]) => `<li><span>${esc(a)}</span><b>${esc(b)}</b></li>`).join('')}</ul></section>
<section><h2>Exactly what changed</h2><p>${esc(t.change)}</p><pre>${esc(t.diff)}</pre></section>
<section class="two"><div><h2>Put it on the live site</h2><ol class="n">${t.publish.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div><div><h2>Undo it</h2><ol class="n">${t.undo.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div></section>
<section><h2>What could still go wrong</h2>${t.risk.map((x) => `<p>${esc(x)}</p>`).join('')}</section>
<section class="foot"><p>Repaired by ${esc(t.by)}. Second look by ${esc(t.look)}. Made on a private practice site with a planted fault. No client, no live site. No person has read this change yet, and the live-site steps have not been tried on a live site.</p></section>
</main></body></html>`;
  fs.writeFileSync(path.join(D, `proof/ticket-${n}.html`), html); console.log(`proof/ticket-${n}.html`, (html.length / 1024 | 0) + ' KB');
}
