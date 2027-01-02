#!/usr/bin/env node
/* A refresh puts the canonical DirRM player back where it was, on dirrm.html and
   standalone. Real files, real Chrome, real reloads.   node bin/verify-dirrm-resume-22J47RT.js */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { execFileSync } = require('child_process');
const puppeteer = require('/home/vinta/vintinuum-api/node_modules/puppeteer');
const ROOT = path.join(__dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), '22j47rt-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, d) => { c ? pass++ : fail++; console.log(`  ${c ? '✓' : '✗'} ${n}${d !== undefined ? '  [' + d + ']' : ''}`); };
const MIME = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.webm': 'video/webm', '.wav': 'audio/wav', '.txt': 'text/plain', '.pdf': 'application/pdf' };

function pdf(n) {
  const o = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'], kids = [];
  for (let i = 1; i <= n; i++) {
    const s = `BT /F1 40 Tf 72 700 Td (Page ${i}) Tj ET`;
    o.push(`<</Length ${s.length}>>stream\n${s}\nendstream`);
    o.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Contents ${o.length} 0 R>>`);
    kids.push(o.length + ' 0 R');
  }
  o[1] = `<</Type/Pages/Count ${n}/Kids[${kids.join(' ')}]>>`;
  let out = '%PDF-1.4\n'; const at = [];
  o.forEach((b, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${b}\nendobj\n`; });
  const x = out.length;
  return out + `xref\n0 ${o.length + 1}\n0000000000 65535 f \n` + at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')
    + `trailer<</Size ${o.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
}
const ff = a => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
ff(['-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=15', '-f', 'lavfi', '-i', 'sine', '-t', '120', '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-b:v', '150k', '-c:a', 'libvorbis', path.join(TMP, 'v.webm')]);
ff(['-f', 'lavfi', '-i', 'sine', '-t', '120', path.join(TMP, 'a.wav')]);
fs.writeFileSync(path.join(TMP, 't.txt'), Array.from({ length: 600 }, (_, i) => 'line ' + i).join('\n'));
fs.writeFileSync(path.join(TMP, 'b.pdf'), pdf(12));

const server = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]);
  const f = p.startsWith('/m/') ? path.join(TMP, path.basename(p)) : path.join(ROOT, path.normalize(p));
  fs.readFile(f, (e, buf) => {
    if (e) { r.writeHead(404); return r.end(); }
    const h = { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Accept-Ranges': 'bytes' };
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
    if (!m) { r.writeHead(200, { ...h, 'Content-Length': buf.length }); return r.end(buf); }
    const a = +m[1], b = Math.min(m[2] ? +m[2] : Infinity, buf.length - 1);
    r.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${buf.length}`, 'Content-Length': b - a + 1 }); r.end(buf.subarray(a, b + 1));
  });
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}/`;
  const browser = await puppeteer.launch({ headless: 'new', timeout: 120000, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const page = async () => { const p = await browser.newPage(); await p.setViewport({ width: 1280, height: 800 }); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return p; };
  const frame = async p => { for (let i = 0; i < 50; i++) { const h = await p.$('#shell iframe'); if (h) return h.contentFrame(); await sleep(200); } return null; };
  const media = f => f.evaluate(() => { const m = player.mediaElement; return m && { t: m.currentTime, paused: m.paused }; });
  const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { const v = await fn(); if (v) return v; } catch {} await sleep(250); } return null; };
  const seek = async (f, t, paused) => { await until(() => f.evaluate(() => player.mediaElement && player.mediaElement.readyState >= 1)); await sleep(2000);
    await f.evaluate((t, paused) => { const m = player.mediaElement; m.currentTime = t; paused ? m.pause() : m.play(); }, t, paused); await sleep(1800); };
  try {
    console.log('standalone player');
    for (const [file, paused] of [['v.webm', false], ['a.wav', true]]) {
      const p = await page();
      await p.goto(BASE + 'dirrm-player.html?url=' + encodeURIComponent(BASE + 'm/' + file));
      await seek(p.mainFrame(), 62, paused);
      const before = await media(p.mainFrame());
      await p.reload(); await sleep(4500);
      const after = await media(p.mainFrame());
      ok(`${file} returns to its spot after refresh`, after && after.t >= before.t - 1.5 && after.t < before.t + 7, `${before.t.toFixed(1)}s → ${after && after.t.toFixed(1)}s`);
      ok(`${file} stays ${paused ? 'paused' : 'playing'}`, after && after.paused === paused);
      ok(`${file}: no page errors`, !p.errs.length, p.errs.join(' | ') || undefined);
      await p.close();
    }
    {
      const p = await page();
      await p.goto(BASE + 'dirrm-player.html?url=' + encodeURIComponent(BASE + 'm/t.txt'));
      await until(() => p.evaluate(() => { const e = document.querySelector('[data-dirrm-text]'); return e && e.scrollHeight > 2000; }));
      await sleep(500); await p.evaluate(() => { document.querySelector('[data-dirrm-text]').scrollTop = 1500; }); await sleep(1500);
      await p.reload();
      const top = await until(() => p.evaluate(() => { const e = document.querySelector('[data-dirrm-text]'); return e && e.scrollTop > 0 && e.scrollTop; }));
      ok('text returns to its scroll position', Math.abs(top - 1500) < 40, top);
      await p.goto(BASE + 'dirrm-player.html?url=' + encodeURIComponent(BASE + 'm/b.pdf'));
      const pdfState = () => p.evaluate(() => { const i = document.querySelector('.dirrm-pdf-reader canvas') && document.querySelector('#dirrm-engine input[aria-label^="Go to page"]'); return i && { page: +i.value }; });
      const ready = await until(pdfState, 30000);
      ok('PDF opens in the page-aware reader', !!ready);
      if (ready) {
await sleep(1000); await p.click('#dirrm-engine input[aria-label^="Go to page"]', { clickCount: 3 }); await p.keyboard.type('7'); await p.keyboard.press('Enter');
        await sleep(1800); await p.reload();
        const s = await until(async () => { const x = await pdfState(); return x && x.page === 7 && x; }, 30000);
        ok('PDF returns to page 7 after refresh', !!s, s && s.page);
      }
      await p.close();
    }

    console.log('dirrm.html');
    {
      const p = await page();
      await p.goto(BASE + 'dirrm.html');
      await p.type('#url-input', BASE + 'm/v.webm'); await p.click('#url-form button');
      let f = await frame(p);
      await seek(f, 45, false);
      await p.reload(); f = await frame(p); await sleep(4500);
      let a = f && await media(f);
      ok('pasted link reopens at its spot', a && a.t >= 45 && a.t < 57, a && a.t.toFixed(1));
      ok('embedded player loads no sign-in gate', f && await f.evaluate(() => !window.__vintWelcomeGate && !document.getElementById('vwg-pill')));
      await p.click('#back'); await p.reload(); await sleep(2000);
      ok('Back is an explicit stop: refresh stays on the landing page', await p.evaluate(() => document.body.dataset.state === 'idle'));

      const [chooser] = await Promise.all([p.waitForFileChooser(), p.click('#drop')]);
      await chooser.accept([path.join(TMP, 'a.wav')]);
      f = await frame(p); await seek(f, 70, false);
      await p.reload(); f = await frame(p); await sleep(4500);
      a = f && await media(f);
      ok('local file reopens at its spot with no re-pick', a && a.t >= 70 && a.t < 82, a && a.t.toFixed(1));
      for (const w of [320, 375, 768, 1280, 1920]) {
        await p.setViewport({ width: w, height: 700 }); await sleep(250);
        const g = await p.evaluate(() => { const b = document.querySelector('.shell-bar').getBoundingClientRect(), i = document.querySelector('#shell iframe').getBoundingClientRect();
          return { gap: i.top - b.bottom, right: i.right - innerWidth, bottom: i.bottom - innerHeight }; });
        ok(`no overlap or overflow at ${w}px`, g.gap >= -0.5 && g.right <= 0.5 && g.bottom <= 0.5);
      }
      ok('dirrm.html: no page errors', !p.errs.length, p.errs.join(' | ') || undefined);
      await p.close();
    }
  } catch (e) { fail++; console.error(e); }
  await browser.close(); server.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`${pass}/${pass + fail} pass`); process.exit(fail ? 1 : 0);
})();
