#!/usr/bin/env node
'use strict';
// template.html + the partner agreement -> index.html. Run it after changing either one.
const fs = require('fs'), path = require('path'), { html, version } = require('./lib/agreement');
function eye(score) {
  let t = '';
  for (let i = 0; i < 100; i++) {
    const a = (i / 100) * 2 * Math.PI - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), lit = i < score, r = lit ? 97 : 90;
    t += `<line${lit ? ` class="on" style="--i:${i}"` : ''} x1="${(c * 78).toFixed(1)}" y1="${(s * 78).toFixed(1)}" x2="${(c * r).toFixed(1)}" y2="${(s * r).toFixed(1)}"/>`;
  }
  return `<svg class="eye" viewBox="-100 -100 200 200" role="img" aria-label="Score ${score} out of 100">${t}<text class="num" y="16">${score}</text><text class="of" y="40">out of 100</text></svg>`;
}
const build = () => fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8').replace('{{EYE}}', () => eye(55)).replace('{{VERSION}}', () => version()).replace('{{AGREEMENT}}', () => html());
if (require.main === module) { fs.writeFileSync(path.join(__dirname, 'index.html'), build()); console.log(`index.html built, agreement version ${version()}`); }
module.exports = { build };
