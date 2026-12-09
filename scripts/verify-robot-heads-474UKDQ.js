#!/usr/bin/env node
'use strict';
// Restored robot head contract. --browser renders the actual world and rig at
// five widths. --live checks deployed source parity; neither mode mutates API.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.resolve(__dirname, '..');
let passed = 0;
function check(label, ok) { assert(ok, label); console.log('PASS ' + label); passed++; }
(async () => {
  const html = fs.readFileSync(path.join(root, 'world.html'), 'utf8');
  const client = fs.readFileSync(path.join(root, 'body/world/world-client.js'), 'utf8');
  const rig = fs.readFileSync(path.join(root, 'body/world/rigged-presence.js'), 'utf8');
  check('world has no edit head control', !/<button[^>]+id="editHeadBtn"/.test(html));
  check('world does not load the head editor', !/<script[^>]+head_editor/.test(html));
  check('world has no editor click handler', !html.includes('HeadEditor.open'));
  check('world exposes no editHead action', !client.includes('World.editHead ='));
  check('self and visitors request the integrated robot head', /RiggedPresence.create\(\{ THREE, mods: World._mods, opts: \{ robotHead: true \} \}\)/.test(client));
  check('council requests the integrated robot head', client.includes('cloud: cfg, robotHead: true'));
  check('generated face is bypassed in robot mode', rig.includes('if (bustUrl && !opts.robotHead)'));
  check('legacy morph is inert in robot mode', rig.includes('if (!morph || opts.robotHead) return;'));
  check('sculpted sphere is not attached over the rig head', !client.includes('headBone.add(sculptHead)'));
  const glb = fs.readFileSync(path.join(root, 'body/three3d/assets/xbot.glb'));
  const model = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  const head = model.nodes.findIndex(n => /Head$/.test(n.name || ''));
  check('original asset contains a skinned head joint', head >= 0 && model.skins.some(s => s.joints.includes(head)));
  check('original robot retains idle, walk and run animation', ['idle','walk','run'].every(n => model.animations.some(a => a.name === n)));
  if (process.argv.includes('--live')) {
    for (const file of ['world.html', 'body/world/world-client.js', 'body/world/rigged-presence.js']) {
      const r = await fetch('https://vintinuum.com/' + file, {signal: AbortSignal.timeout(20000)});
      check('public ' + file + ' matches checked source', r.ok && await r.text() === fs.readFileSync(path.join(root, file), 'utf8'));
    }
  }
  if (process.argv.includes('--browser')) {
    const http = require('http');
    const srv = http.createServer((req, res) => {
      const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
      if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
      fs.readFile(file, (err, b) => {
        if (err) {res.writeHead(404); return res.end();}
        res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.html') ? 'text/html' : 'application/octet-stream'); res.end(b);
      });
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    let browser;
    try {
      const puppeteer = require('/home/vinta/vintinuum-api/node_modules/puppeteer');
      browser = await puppeteer.launch({headless:true, timeout:30000, args:['--no-sandbox','--disable-dev-shm-usage']});
      const page = await browser.newPage();
      await page.goto('http://127.0.0.1:' + srv.address().port + '/world.html', {waitUntil:'domcontentloaded', timeout:30000});
      await page.waitForFunction(() => window.VintinuumWorld && VintinuumWorld._selfRig, {timeout:45000});
      for (const width of [320,375,768,1280,1920]) {
        await page.setViewport({width, height:900});
        const state = await page.evaluate(() => {
          const rig = VintinuumWorld._selfRig;
          let head = null, skin = 0;
          rig.root.traverse(o => { if(o.isBone && /Head$/.test(o.name)) head = o; if(o.isSkinnedMesh && o.visible) skin++; });
          const buttons = [...document.querySelectorAll('#leave,#topctl button,#movectl button')].map(el => ({id:el.id,r:el.getBoundingClientRect()})).filter(x => x.r.width && x.r.height);
          return {integrated:!!head && skin > 0 && !rig.bust && !rig._forgeHead, editor:!!document.getElementById('editHeadBtn'), overflow:document.documentElement.scrollWidth > innerWidth, controls:buttons.every(x => x.r.left >= 0 && x.r.right <= innerWidth), collision:buttons.some((a,i) => buttons.slice(i+1).some(b=>a.r.left<b.r.right && a.r.right>b.r.left && a.r.top<b.r.bottom && a.r.bottom>b.r.top))};
        });
        check(width + 'px renders original integrated head without duplicate bust', state.integrated);
        check(width + 'px has no editor, horizontal overflow or control collision', !state.editor && !state.overflow && state.controls && !state.collision);
      }
      await page.screenshot({path:'/tmp/474UKDQ-robot-world.png'});
    } finally { if(browser) await browser.close(); await new Promise(r=>srv.close(r)); }
  }
  console.log(`${passed}/${passed} checks passed`);
})().catch(e => {console.error(`FAIL after ${passed} passes: ${e.stack}`); process.exitCode=1;});
