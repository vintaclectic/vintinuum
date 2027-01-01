'use strict';
const { parse, lineCounter } = require('./html');

const LIMITS = { htmlTransferBytes: 150 * 1024, compressMinBytes: 10 * 1024, slowMs: 2500 };
const clip = s => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length > 160 ? s.slice(0, 157) + '…' : s; };

/**
 * One fetched HTML page → { issues: [{ rule, evidence, line }], links, assets, facts }.
 * Reads only; no network.
 */
function analyzePage({ url, text, headers = {}, transferBytes = 0, decodedBytes = 0, ttfbMs = 0, truncated = false }) {
  const { els, visibleTextLength, inlineScriptBytes } = parse(text);
  const line = lineCounter(text);
  const issues = [];
  const add = (rule, evidence, el) => issues.push({ rule, evidence: clip(evidence), line: el ? line(el.pos) : null });
  const src = el => text.slice(el.pos, Math.min(text.indexOf('>', el.pos) + 1 || el.pos + 160, el.pos + 160));
  const by = t => els.filter(e => e.tag === t);
  const meta = name => els.find(e => e.tag === 'meta' && (e.attrs.name || '').toLowerCase() === name);

  const scripts = by('script');
  // A page that is an empty shell until scripts run: what is missing from the HTML may appear later.
  // Measured on our own sites: server-written pages carry 2.8+ text characters per 100 of
  // inline script, app pages (world.html) about 1.2.
  const jsDependent = scripts.length > 0 && (visibleTextLength < 200 || visibleTextLength < inlineScriptBytes * 0.02);

  let base = url;
  const baseEl = els.find(e => e.tag === 'base' && e.attrs.href);
  if (baseEl) { try { base = new URL(baseEl.attrs.href, url).href; } catch { /* unusable base is ignored by browsers too */ } }

  // ── accessibility ──
  const html = by('html')[0];
  if (!html || !(html.attrs.lang || html.attrs['xml:lang'] || '').trim()) add('html-lang', html ? src(html) : 'no html tag', html);
  for (const el of by('img')) {
    const a = el.attrs;
    if (el.hidden || a.role === 'presentation' || a.role === 'none' || (a.width === '1' && a.height === '1')) continue;
    if (!('alt' in a) && !a['aria-label'] && !a['aria-labelledby'] && !a.title) add('img-alt', src(el), el);
  }
  const heads = els.filter(e => /^h[1-6]$/.test(e.tag) && !e.hidden);
  if (!heads.length) add('no-headings', 'no h1 to h6 found');
  else if (!heads.some(h => h.tag === 'h1')) add('no-h1', `first heading is ${heads[0].tag}: ${heads[0].text}`, heads[0]);
  for (const el of els) {
    if (el.hidden || el.inSvg) continue;
    const isLink = el.tag === 'a' && 'href' in el.attrs;
    if ((isLink || el.tag === 'button') && !el.text.trim() && !el.named) add('control-name', src(el), el);
  }
  const labelFor = new Set(by('label').map(l => l.attrs.for).filter(Boolean));
  for (const el of els) {
    if (!/^(input|select|textarea)$/.test(el.tag) || el.hidden || el.inLabel) continue;
    if (/^(hidden|submit|button|reset|image)$/i.test(el.attrs.type || '')) continue;
    const a = el.attrs;
    if (!a['aria-label'] && !a['aria-labelledby'] && !a.title && !(a.id && labelFor.has(a.id))) add('input-label', src(el), el);
  }
  const vp = meta('viewport');
  if (!vp) add('no-viewport', 'no viewport tag');
  else if (/user-scalable\s*=\s*(no|0)\b|maximum-scale\s*=\s*1(\.0*)?\s*(,|$)/i.test(vp.attrs.content || '')) add('zoom-blocked', vp.attrs.content, vp);

  // ── search ──
  const title = els.find(e => e.tag === 'title' && !e.inSvg);
  if (!title || !title.text.trim()) add('no-title', title ? 'title is empty' : 'no title tag', title);
  const desc = meta('description');
  if (!desc || !(desc.attrs.content || '').trim()) add('no-description', desc ? 'description is empty' : 'no description tag', desc);
  const robotsMeta = meta('robots');
  if (robotsMeta && /\b(noindex|none)\b/i.test(robotsMeta.attrs.content || '')) add('noindex', src(robotsMeta), robotsMeta);
  else if (/\b(noindex|none)\b/i.test(String(headers['x-robots-tag'] || ''))) add('noindex', `x-robots-tag: ${headers['x-robots-tag']}`);

  // ── speed ──
  if (truncated) add('page-too-large', `stopped after ${Math.round(transferBytes / 1024)} KB`);
  if (transferBytes > LIMITS.htmlTransferBytes) add('heavy-html', `${Math.round(transferBytes / 1024)} KB to download, ${Math.round(decodedBytes / 1024)} KB unpacked`);
  if (!headers['content-encoding'] && decodedBytes > LIMITS.compressMinBytes) add('no-compression', `${Math.round(decodedBytes / 1024)} KB sent without compression`);
  if (ttfbMs > LIMITS.slowMs) add('slow-response', `first byte after ${ttfbMs} ms`);
  for (const el of scripts) {
    const a = el.attrs;
    if (el.inHead && a.src && !('async' in a) && !('defer' in a) && (a.type || '').toLowerCase() !== 'module') add('blocking-script', src(el), el);
  }

  // ── addresses ──
  const links = [], assets = [];
  const resolve = raw => { try { return new URL(raw.trim(), base); } catch { return null; } };
  for (const el of els) {
    if (el.tag !== 'a' || !('href' in el.attrs)) continue;
    const raw = el.attrs.href.trim();
    if (raw.startsWith('#')) continue;
    if (/^javascript:/i.test(raw) || /^(mailto|tel|sms|data|blob):/i.test(raw)) continue;
    const u = raw && resolve(raw);
    if (!u) { if (!el.hidden) add('bad-link', src(el), el); continue; }
    if (!/^https?:$/.test(u.protocol)) continue;
    u.hash = '';
    links.push({ url: u.href, text: clip(el.text), line: line(el.pos) });
  }
  const secure = url.startsWith('https:');
  for (const el of els) {
    let raw = null;
    if (/^(img|script|iframe|source|video|audio|embed)$/.test(el.tag)) raw = el.attrs.src;
    else if (el.tag === 'link' && /\b(stylesheet|icon|manifest)\b/i.test(el.attrs.rel || '')) raw = el.attrs.href;
    if (!raw || /^(data|blob|javascript|about):/i.test(raw.trim())) continue;
    const u = resolve(raw);
    if (!u || !/^https?:$/.test(u.protocol)) continue;
    if (secure && u.protocol === 'http:') add('mixed-content', src(el), el);
    u.hash = '';
    if (el.tag !== 'iframe') assets.push({ url: u.href, kind: el.tag, line: line(el.pos) });
  }

  return {
    issues, links, assets,
    facts: {
      title: title ? clip(title.text) : null, visibleTextLength, inlineScriptKb: Math.round(inlineScriptBytes / 1024),
      jsDependent, images: by('img').length,
      // alt="" is correct for decoration, so it is counted here and not reported as a fault
      emptyAltImages: by('img').filter(e => 'alt' in e.attrs && !e.attrs.alt.trim()).length, headings: heads.length, scripts: scripts.length,
    },
  };
}

module.exports = { analyzePage, LIMITS };
