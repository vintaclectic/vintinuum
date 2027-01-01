'use strict';
// The weekly messages come from 3ETEXVG-outreach-templates.md, so there is one place to edit the words.
const fs = require('fs'), path = require('path');
const FILE = path.resolve(__dirname, '../../../3ETEXVG-outreach-templates.md');

function template(week, md = fs.readFileSync(FILE, 'utf8')) {
  const part = md.split(/^(?=## )/m).find(s => s.startsWith(`## Weekly message ${week}\n`));
  const subject = part && /^\*\*Subject:\*\* (.+)$/m.exec(part);
  const body = part && part.split('\n').filter(l => /^>( |$)/.test(l)).map(l => l.replace(/^> ?/, '')).join('\n').trim();
  if (!subject || !body) throw new Error(`outreach templates: weekly message ${week} not found`);
  return { subject: subject[1].trim(), body };
}
/** Fills the blanks. A blank nobody filled stops the draft instead of reaching a partner. */
function fill(week, values, md) {
  const t = template(week, md), one = v => String(v).replace(/[\r\n]+/g, ' ');
  const put = text => text.replace(/\[([a-zA-Z][^\]]*)\]/g, (_, k) => { if (values[k] === undefined || values[k] === '') throw new Error(`message ${week}: nothing to put in [${k}]`); return k === 'results' ? values[k] : one(values[k]); });
  return { subject: put(t.subject), body: put(t.body) };
}
module.exports = { template, fill };
