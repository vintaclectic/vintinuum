#!/usr/bin/env node
'use strict';
// Local preview: the page plus the intake, on this machine only.
//   node server.js                            form closed (the default)
//   WEBSITE_CHECK_INTAKE=on node server.js    form open, requests go to the local store
const http = require('http'), fs = require('fs'), path = require('path');
const { createIntake, isOn, DEFAULT_STORE } = require('./lib/intake');
const { version } = require('./lib/agreement');
const ROOT = path.resolve(__dirname, '../..'), HOME = '/pilot/website-check/';
const FILES = { [HOME]: ['pilot/website-check/index.html', 'text/html; charset=utf-8'], [HOME + 'page.js']: ['pilot/website-check/page.js', 'text/javascript; charset=utf-8'], '/assets/fonts/anek-latin.woff2': ['assets/fonts/anek-latin.woff2', 'font/woff2'], '/assets/venture-desk/favicon.svg': ['assets/venture-desk/favicon.svg', 'image/svg+xml'] };

function createServer(opts = {}) {
  const intake = createIntake({ agreement: version(), ...opts });
  return http.createServer((req, res) => {
    const url = req.url.split('?')[0], f = req.method === 'GET' && FILES[url];
    if (f) { res.writeHead(200, { 'content-type': f[1], 'cache-control': 'no-store' }); return res.end(fs.readFileSync(path.join(ROOT, f[0]))); }
    if (url === '/') { res.writeHead(302, { location: HOME }); return res.end(); }
    intake(req, res);
  });
}
if (require.main === module) {
  const enabled = isOn(process.env), store = process.env.WEBSITE_CHECK_STORE || DEFAULT_STORE, port = Number(process.env.PORT) || 8791;
  createServer({ enabled, store }).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}${HOME}\nform: ${enabled ? `open, saving to ${store}` : 'closed (set WEBSITE_CHECK_INTAKE=on to open it)'}`));
}
module.exports = { createServer, HOME };
