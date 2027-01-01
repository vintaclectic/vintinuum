'use strict';
/**
 * Small, dependency-free HTML reader for the website check.
 *
 * The fixture baseline matched whole tags with regular expressions. On real
 * pages that reads <a>/<img> strings out of inline scripts and comments, misses
 * headings with nested tags, and misses unquoted or re-ordered attributes. This
 * walks the document once as a browser would tokenize it, in linear time.
 */
const RAW = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
// Browsers stop nesting at about this depth too. Without a cap, a page of unclosed
// tags makes every later tag walk the whole stack (measured: 10 s for 500 KB).
const MAX_DEPTH = 512;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', copy: '©', raquo: '»', laquo: '«', mdash: '—', ndash: '–' };

function decode(s) {
  if (!s || s.indexOf('&') < 0) return s || '';
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, e) => {
    if (e[0] === '#') {
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

const isSpace = c => c === 32 || (c >= 9 && c <= 13);

/** Read attributes from `i` (just after the tag name) to the closing '>'. */
function readAttrs(html, i) {
  const attrs = Object.create(null);
  const n = html.length;
  for (;;) {
    while (i < n && (isSpace(html.charCodeAt(i)) || html[i] === '/')) i++;
    if (i >= n) return { attrs, end: n, closed: false };
    if (html[i] === '>') return { attrs, end: i + 1, closed: true };
    const s = i++;
    while (i < n && !isSpace(html.charCodeAt(i)) && html[i] !== '=' && html[i] !== '>' && html[i] !== '/') i++;
    const name = html.slice(s, i).toLowerCase();
    while (i < n && isSpace(html.charCodeAt(i))) i++;
    let value = '';
    if (html[i] === '=') {
      i++;
      while (i < n && isSpace(html.charCodeAt(i))) i++;
      const q = html[i];
      if (q === '"' || q === "'") {
        const e = html.indexOf(q, i + 1);
        if (e < 0) return { attrs, end: n, closed: false };
        value = html.slice(i + 1, e); i = e + 1;
      } else {
        const v = i;
        while (i < n && !isSpace(html.charCodeAt(i)) && html[i] !== '>') i++;
        value = html.slice(v, i);
      }
    }
    if (!(name in attrs)) attrs[name] = decode(value);   // first one wins, as in browsers
  }
}

/**
 * → flat list of elements in document order:
 *   { tag, attrs, pos, text, named, hidden, inHead, inSvg }
 * `text` is the visible text inside; `named` also counts img alt / aria-label inside.
 */
function parse(html) {
  const els = [], stack = [];
  const lower = html.toLowerCase();
  const n = html.length;
  let i = 0, visible = 0, inlineScriptBytes = 0, tooDeep = 0;

  const addText = (t) => {
    const s = decode(t).replace(/\s+/g, ' ');
    if (!s.trim()) return;
    const top = stack[stack.length - 1];
    if (!top || !(top.hidden || top.inHead)) visible += s.trim().length;
    for (const e of stack) if (e.keep && e.text.length < 400) e.text += s;
  };

  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { addText(html.slice(i)); break; }
    if (lt > i) addText(html.slice(i, lt));
    if (html.startsWith('<!--', lt)) { const e = html.indexOf('-->', lt + 4); i = e < 0 ? n : e + 3; continue; }
    const c = html.charCodeAt(lt + 1);
    if (html[lt + 1] === '!' || html[lt + 1] === '?') { const e = html.indexOf('>', lt); i = e < 0 ? n : e + 1; continue; }
    const closing = html[lt + 1] === '/';
    const s = lt + (closing ? 2 : 1);
    const c0 = closing ? html.charCodeAt(s) : c;
    if (!((c0 >= 65 && c0 <= 90) || (c0 >= 97 && c0 <= 122))) { addText('<'); i = lt + 1; continue; }
    let e = s;
    while (e < n && !isSpace(html.charCodeAt(e)) && html[e] !== '>' && html[e] !== '/') e++;
    const tag = lower.slice(s, e);
    const r = readAttrs(html, e);
    i = r.end;
    if (!r.closed) break;                                 // cut off mid-tag (truncated body)
    if (closing) {
      if (tooDeep > 0) { tooDeep--; continue; }
      for (let k = stack.length - 1; k >= 0; k--) if (stack[k].tag === tag) { stack.length = k; break; }
      continue;
    }
    const parent = stack[stack.length - 1];
    const a = r.attrs;
    const el = {
      tag, attrs: a, pos: lt, text: '', named: false,
      keep: /^(a|button|h[1-6]|label|title)$/.test(tag),
      inHead: !!(parent && parent.inHead) || tag === 'head',
      inSvg: !!(parent && parent.inSvg) || tag === 'svg',
      inLabel: !!(parent && parent.inLabel) || tag === 'label',
      hidden: !!(parent && parent.hidden) || 'hidden' in a || a['aria-hidden'] === 'true' ||
        tag === 'template' || tag === 'noscript' || /display\s*:\s*none/i.test(a.style || ''),
    };
    if (tag === 'body') { el.inHead = false; stack.length = 0; tooDeep = 0; }
    els.push(el);
    const names = (a['aria-label'] || a['aria-labelledby'] || a.title || (tag === 'img' && a.alt) || '').trim();
    if (names) { el.named = true; for (const p of stack) p.named = true; }
    if (RAW.has(tag) && !el.inSvg) {
      let close = lower.indexOf('</' + tag, i);
      if (close < 0) close = n;
      if (tag === 'title') el.text = decode(html.slice(i, close)).replace(/\s+/g, ' ').trim();
      if (tag === 'script' && !a.src) inlineScriptBytes += close - i;
      const gt = html.indexOf('>', close);
      i = close === n || gt < 0 ? n : gt + 1;
      continue;
    }
    const selfClosed = html[r.end - 2] === '/' && el.inSvg;
    if (!VOID.has(tag) && !selfClosed) { if (stack.length < MAX_DEPTH) stack.push(el); else tooDeep++; }
  }
  return { els, visibleTextLength: visible, inlineScriptBytes };
}

function lineCounter(html) {
  const starts = [0];
  for (let i = html.indexOf('\n'); i >= 0; i = html.indexOf('\n', i + 1)) starts.push(i + 1);
  return pos => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= pos) lo = m; else hi = m - 1; }
    return lo + 1;
  };
}

module.exports = { parse, decode, lineCounter };
