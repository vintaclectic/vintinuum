'use strict';
// The partner agreement as the page shows it: sections 1 to 9, word for word.
// Left out: the internal status block on top, one internal drafting note, and the sign-up appendix.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const FILE = path.resolve(__dirname, '../../../3ETEXVG-partner-agreement.md');
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function terms(md = fs.readFileSync(FILE, 'utf8')) {
  const from = md.indexOf('\n## 1. '), to = md.indexOf('\n### Appendix A');
  if (from < 0 || to < from) throw new Error('partner agreement: sections 1 to 9 not found');
  return md.slice(from, to).replace(/^\*\(This section is .*\)\*$/m, '').replace(/\n---\s*$/, '').replace(/\n{3,}/g, '\n\n').trim();
}
/** Changes whenever the wording does, so each consent is tied to the words that were on screen. */
const version = (t = terms()) => crypto.createHash('sha256').update(t).digest('hex').slice(0, 12);

const inline = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
function html(t = terms()) {
  return t.split(/\n\n+/).map(block => {
    if (block.startsWith('## ')) return `<h3>${inline(block.slice(3))}</h3>`;
    if (block.startsWith('- ')) return `<ul>${block.split(/\n(?=- )/).map(l => `<li>${inline(l.slice(2).replace(/\n/g, ' '))}</li>`).join('')}</ul>`;
    return `<p>${inline(block.replace(/^> ?/gm, '').replace(/\n/g, ' '))}</p>`;
  }).join('\n');
}
module.exports = { terms, version, html };
