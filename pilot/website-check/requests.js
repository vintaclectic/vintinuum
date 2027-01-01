#!/usr/bin/env node
'use strict';
// Read or delete trial requests on the machine that holds them.
//   node requests.js            list
//   node requests.js delete WC-1234ABCD
const { list, remove, DEFAULT_STORE } = require('./lib/intake');
const store = process.env.WEBSITE_CHECK_STORE || DEFAULT_STORE, [cmd, ref] = process.argv.slice(2);
if (cmd === 'delete') { const ok = ref && remove(ref, store); console.log(ok ? `${ref} deleted` : `no request ${ref || '(give its number)'}`); process.exit(ok ? 0 : 1); }
const all = list(store);
for (const r of all) console.log(`${r.ref}  ${r.at}\n  ${r.business}  ${r.site}  ${r.email}\n  ${r.worry.replace(/\n/g, '\n  ')}\n  agreed to version ${r.consent.agreement}\n`);
console.log(`${all.length} request${all.length === 1 ? '' : 's'} in ${store}`);
