'use strict';
/** candidates.js → trial-partners.csv, ranked. `node build-list.js` */
const fs = require('fs'), path = require('path');
const score = c => (c.report ? 3 : 0) + (c.checks ? 2 : 0) + (c.sites ? 2 : 0) + (c.small ? 2 : 0) + (c.issue ? 1 : 0) - (c.drawback ? 2 : 0);
const ranked = () => require('./candidates').map(c => ({ ...c, score: score(c) })).sort((a, b) => b.score - a.score || (b.price || 0) - (a.price || 0) || a.name.localeCompare(b.name)).map((c, i) => ({ rank: i + 1, ...c }));
const COLS = [
  ['rank', c => c.rank], ['top_10', c => c.rank <= 10 ? 'yes' : ''], ['score', c => c.score], ['business', c => c.name], ['website', c => c.site], ['city', c => c.city], ['type', c => c.type],
  ['why_it_fits', c => c.why], ['their_words_report', c => c.report], ['their_words_checks', c => c.checks], ['their_words_size', c => [c.small, c.sites].filter(Boolean).map(x => x[0]).join(' | ')],
  ['lowest_monthly_price_usd', c => c.price], ['visible_issue', c => c.issue || 'none obvious'], ['drawback', c => c.drawback], ['source_url', c => c.source], ['contact_page', c => c.contact],
];
const cell = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
const csv = () => [COLS.map(c => c[0]), ...ranked().map(r => COLS.map(c => cell(c[1](r))))].map(r => r.join(',')).join('\n') + '\n';
module.exports = { ranked, csv, COLS };
if (require.main === module) { fs.writeFileSync(path.join(__dirname, 'trial-partners.csv'), csv()); for (const r of ranked()) console.log(r.rank, r.score, r.price, r.name); }
