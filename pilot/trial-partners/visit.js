'use strict';
/**
 * One polite look at a candidate's public pages: robots.txt, the page that describes
 * its maintenance service, the home page and the contact page. GET only, one request
 * a second, robots.txt obeyed, no forms. It reuses the gate in ../site-check.
 * It does not run the full website check: nobody here has agreed to one.
 *
 *   node visit.js <planPageUrl> [...]   → one JSON line per site on stdout
 */
const { Fetcher } = require('../site-check/lib/fetcher');

const strip = h => h.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;/g, "'").replace(/\s+/g, ' ').trim();
const attr = (tag, n) => { const m = new RegExp(`\\s${n}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag); return m ? (m[2] ?? m[3] ?? m[4]) : null; };
const around = (t, re, n, pad = 70) => [...t.matchAll(re)].slice(0, n).map(m => t.slice(Math.max(0, m.index - pad), m.index + m[0].length + pad));

function look(r) {
  const h = r.text, t = strip(h), metas = h.match(/<meta\b[^>]*>/gi) || [], imgs = h.match(/<img\b[^>]*>/gi) || [];
  const meta = n => { const m = metas.find(x => (attr(x, 'name') || '').toLowerCase() === n); return m ? attr(m, 'content') : null; };
  return {
    url: r.url, status: r.status, ttfbMs: r.ttfbMs, kb: Math.round(r.transferBytes / 1024), htmlKb: Math.round(r.decodedBytes / 1024),
    title: (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(h) || [])[1]?.trim().slice(0, 140) || null,
    description: meta('description')?.slice(0, 160) ?? null, viewport: meta('viewport'),
    h1: (h.match(/<h1\b[\s\S]*?<\/h1>/gi) || []).length, images: imgs.length, noAlt: imgs.filter(i => attr(i, 'alt') === null).length,
    words: t.split(' ').length, generator: meta('generator'),
    copyright: around(t, /(©|&copy;|&#169;|copyright)\s*(©|&copy;|&#169;)?[^.]{0,40}?(19|20)\d\d(\s*[-–]\s*(19|20)\d\d)?/gi, 2, 10),
    place: around(t, /\b[A-Z][a-zA-Z.]+(?: [A-Z][a-zA-Z.]+)?, (?:A[LKZR]|C[AOT]|DE|FL|GA|HI|I[DLNA]|K[SY]|LA|M[EDAINSOT]|N[EVHJMYCD]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[TA]|W[AVIY]|Ohio|Michigan|Maine|Oregon|Washington|Wisconsin|Minnesota|Colorado|Texas|Florida|Kentucky|Virginia|West Virginia|Nevada|New Hampshire|Pennsylvania|North Carolina|Tennessee|Georgia)\b/g, 3, 30),
    evidence: around(t, /monthly (?:\w+ ){0,3}report|broken[- ]links?|care plan|maintenance plan|sites? (?:under|in) (?:my|our) care|accessib/gi, 6),
    size: around(t, /\b(solo|one[- ](?:person|woman|man)|freelanc\w+|small team|family[- ]owned|boutique|husband|team of \w+|locally owned|woman[- ]owned|I am a|I'm a|since (?:19|20)\d\d)\b/gi, 4),
    insecure: (h.match(/<(?:img|script|iframe|source)\b[^>]*\ssrc\s*=\s*["']http:\/\/[^"']+/gi) || []).length,
    html: h,
  };
}

async function visit(start) {
  const u = new URL(start), bare = u.host.replace(/^www\./, ''), hosts = [bare, 'www.' + bare];
  const f = new Fetcher({ scope: hosts.map(host => ({ host })), maxRequests: 25, timeoutMs: 25000 });
  const out = { site: bare, start, visitedAt: new Date().toISOString(), pages: {}, errors: {} };
  const get = async (k, url) => {
    try { const r = await f.fetch('GET', url, { wantBody: true }); out.pages[k] = look(r); out.pages[k].hops = r.hops.length; } catch (e) { out.errors[k] = `${e.code || ''} ${e.message} ${e.target || ''}`.trim(); }
  };
  await get('plan', start);
  if (/^E(ROBOTS|NOTFOUND)|^ENOTFOUND/.test(out.errors.plan || '') && !/asks not/.test(out.errors.plan)) return done();
  await get('home', `${u.protocol}//${u.host}/`);
  const src = (out.pages.home || out.pages.plan || {}).html || '', base = (out.pages.home || out.pages.plan || {}).url;
  const links = [...src.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map(m => ({ href: attr(m[0].slice(0, m[0].indexOf('>') + 1), 'href'), text: strip(m[1]) })).filter(l => l.href);
  const inside = l => { try { const x = new URL(l.href, base); return hosts.includes(x.host) && /^https?:$/.test(x.protocol) ? x.href.split('#')[0] : null; } catch { return null; } };
  const c = links.find(l => /contact/i.test(l.href) && inside(l)) || links.find(l => /contact|get in touch/i.test(l.text) && inside(l));
  if (c) await get('contact', inside(c)); else out.errors.contact = 'no contact link in the home page HTML';
  out.dudLinks = links.filter(l => /^(#|)$/.test(l.href) && l.text.length > 2).slice(0, 5).map(l => l.text.slice(0, 40));
  return done();
  function done() { for (const p of Object.values(out.pages)) delete p.html; out.requests = f.log; return out; }
}
module.exports = { visit };
if (require.main === module) (async () => { for (const s of process.argv.slice(2)) console.log(JSON.stringify(await visit(s))); })();
