#!/usr/bin/env node
/* DirHaven's player outside DirHaven: every kind of file, opened the way dirrm.html, the launcher and the
   extension open it, in real Chrome, with the brain's real lanes (vintinuum-api/dirrm-lanes.js).
     node bin/verify-dirrm-engine-ZYZC6R6.js [--shots DIR]      LANES=/path/to/dirrm-lanes.js to test another copy */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), dns = require('dns');
const { execFileSync } = require('child_process');
const API_REPO = '/home/vinta/vintinuum-api';
const puppeteer = require(API_REPO + '/node_modules/puppeteer'), express = require(API_REPO + '/node_modules/express');
const ROOT = path.join(__dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'zyz-'));
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0, passes = 0;
const ok = (n, c, d) => { c ? passes++ : fails++; console.log(`  ${c ? '✓' : '✗'} ${n}${d !== undefined ? '  [' + d + ']' : ''}`); return c; };
const f = (n) => path.join(TMP, n);
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
const V = ['-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=24:d=40'], A = ['-f', 'lavfi', '-i', 'sine=frequency=440:d=40'];

function make() {
  ff(...V, ...A, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '24', '-c:a', 'aac', '-movflags', 'faststart', f('movie.mp4'));
  ff(...V, ...A, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '24', '-c:a', 'ac3', f('movie.mkv'));
  ff(...V, ...A, '-c:v', 'mpeg4', '-c:a', 'libmp3lame', f('movie.avi'));
  ff(...V, ...A, '-c:v', 'mpeg4', '-c:a', 'aac', f('odd.mp4'));
  ff(...A, f('song.mp3')); ff(...A, '-c:a', 'wmav2', f('song.wma'));
  ff('-i', f('movie.mp4'), '-c', 'copy', '-hls_time', '4', '-hls_list_size', '0', f('live.m3u8'));
  fs.mkdirSync(f('dash')); ff('-i', f('movie.mp4'), '-c', 'copy', '-f', 'dash', '-seg_duration', '4', f('dash/live.mpd'));
  ff('-f', 'lavfi', '-i', 'testsrc=size=900x600:d=1', '-frames:v', '1', f('photo.jpg'));
  fs.writeFileSync(f('notes.txt'), Array.from({ length: 400 }, (_, i) => 'line ' + i).join('\n'));
  fs.writeFileSync(f('book.pdf'), pdf(5));
  fs.mkdirSync(f('e/META-INF'), { recursive: true });
  fs.writeFileSync(f('e/mimetype'), 'application/epub+zip');
  fs.writeFileSync(f('e/META-INF/container.xml'), '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  fs.writeFileSync(f('e/c.opf'), '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="i"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>T</dc:title><dc:identifier id="i">x</dc:identifier><dc:language>en</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="ncx" href="t.ncx" media-type="application/x-dtbncx+xml"/></manifest><spine toc="ncx"><itemref idref="a"/></spine></package>');
  fs.writeFileSync(f('e/t.ncx'), '<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap><navPoint id="n" playOrder="1"><navLabel><text>One</text></navLabel><content src="a.xhtml"/></navPoint></navMap></ncx>');
  fs.writeFileSync(f('e/a.xhtml'), '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>One</title></head><body><h1>Chapter one</h1><p>' + 'It was a story. '.repeat(300) + '</p></body></html>');
  const zip = (out, names, cwd) => execFileSync('python3', ['-c', 'import zipfile,sys\nz=zipfile.ZipFile(sys.argv[1],"w",zipfile.ZIP_DEFLATED)\nfor n in sys.argv[2:]: z.write(n)', out, ...names], { cwd });
  zip(f('book.epub'), ['mimetype', 'META-INF/container.xml', 'c.opf', 't.ncx', 'a.xhtml'], f('e'));
  zip(f('comic.cbz'), ['photo.jpg'], TMP); zip(f('pack.zip'), ['photo.jpg', 'notes.txt'], TMP);
  fs.copyFileSync(f('movie.mp4'), f('noext'));
}
function pdf(n) {
  const o = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'], kids = [];
  for (let i = 1; i <= n; i++) {
    const s = `BT /F1 40 Tf 72 700 Td (Page ${i}) Tj ET`;
    o.push(`<</Length ${s.length}>>stream\n${s}\nendstream`, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Contents ${o.length + 1} 0 R>>`);
    kids.push(o.length + ' 0 R');
  }
  o[1] = `<</Type/Pages/Count ${n}/Kids[${kids.join(' ')}]>>`;
  let out = '%PDF-1.4\n'; const at = [];
  o.forEach((b, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${b}\nendobj\n`; });
  return out + `xref\n0 ${o.length + 1}\n0000000000 65535 f \n` + at.map((a) => String(a).padStart(10, '0') + ' 00000 n \n').join('') + `trailer<</Size ${o.length + 1}/Root 1 0 R>>\nstartxref\n${out.length}\n%%EOF`;
}

(async () => {
  make();
  // files.test stands in for a stranger's server: Chrome and the lanes both find it on this machine.
  const look = dns.lookup; dns.lookup = (h, o, cb) => (h === 'files.test' ? look('127.0.0.1', o, cb) : look(h, o, cb));
  process.env.DIRRM_LANES_TEST = '1';
  os.loadavg = () => [0, 0, 0];   // the lanes refuse to convert on a busy box; how busy this one is, is not what is tested
  const listen = (app) => new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s.address().port)); });
  const api = express(), events = [];
  api.use((q, r, n) => { r.set({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }); q.method === 'OPTIONS' ? r.end() : n(); });
  api.post('/api/dirrm/play-event', express.json(), (q, r) => { events.push(q.body); r.json({ ok: true }); });
  api.get('/api/health', (q, r) => r.json({ ok: true }));
  require(process.env.LANES || API_REPO + '/dirrm-lanes.js')(api);
  const files = express(); files.use(express.static(TMP, { setHeaders: (r, p) => { if (/noext$/.test(p)) r.type('video/mp4'); } }));
  const site = express(); site.use(express.static(ROOT)); site.use('/local', express.static(TMP));
  site.get('/slow-embed', (q, r) => setTimeout(() => r.send('<body>here now'), 19000));
  site.get('/host', (q, r) => r.send('<!doctype html><meta name=viewport content="width=device-width"><body><script>window.__VINTINUUM_API_BASE=' + JSON.stringify(API) + '</script><script src="/dirrm-launch.js"></script>'));
  const S = await listen(site), P = await listen(api), FP = await listen(files);
  const BASE = `http://127.0.0.1:${S}/`, API = `http://127.0.0.1:${P}`, FILES = `http://files.test:${FP}/`;
  const browser = await puppeteer.launch({ headless: 'new', timeout: 120000, args: ['--no-sandbox', '--host-resolver-rules=MAP files.test 127.0.0.1', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const open = async (file, extra = {}, size = [900, 560]) => {
    await page.setViewport({ width: size[0], height: size[1] });
    await page.goto(BASE + 'dirrm-player.html?' + new URLSearchParams({ api: API, url: /^https?:/.test(file) ? file : FILES + file, ...extra }), { waitUntil: 'load' });
  };
  const st = () => page.evaluate(() => { const E = window.DirRMEngine, s = E && E.store.get(), m = E && E.media(); return s ? { type: s.item?.type, kind: s.resolved?.kind, pb: s.playback, t: s.timeSec, d: s.durationSec, mode: s.mode, src: m?.currentSrc, w: m?.videoWidth, el: m?.currentTime, energy: s.energy, muted: m?.muted } : null; });
  const until = async (fn, ms = 20000) => { const end = Date.now() + ms; let v; while (Date.now() < end) { try { v = await fn(); } catch { v = null; } if (v) return v; await sleep(200); } return null; };
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };

  console.log('\nVideo and audio');
  for (const [file, want] of [['movie.mp4', 'video'], ['movie.mkv', 'video'], ['movie.avi', 'video'], ['odd.mp4', 'video'], ['live.m3u8', 'video'], ['noext', 'video'], ['song.mp3', 'audio'], ['song.wma', 'audio']]) {
    await open(file);
    const s = await until(async () => { const x = await st(); return x && x.t > 1 && x.pb === 'playing' && (want === 'audio' || x.w > 0) && x; });
    ok(`${file} plays`, s && s.type === want && (want === 'audio' || s.w > 0), JSON.stringify(s || await st()).slice(0, 220));
    if (want === 'audio') ok(`${file} is heard, so the visualizer moves`, await until(async () => (await st()).energy > 0.005, 5000));
    await shot(file);
    if (/movie|song.mp3|odd/.test(file)) {
      const d = await until(async () => { const x = await st(); return Math.abs(x.d - 40) < 1.5 && x.d; }, 6000);
      if (!ok(`${file} knows its length`, d, d || (await st()).d)) continue;
      await page.evaluate(() => window.DirRM.seek(20));
      const s2 = await until(async () => { const x = await st(); return x.t > 22 && x.t < 30 && x.pb === 'playing' && x; }, 15000);
      ok(`${file} seeks forward and keeps playing`, s2, s2 && s2.t);
    }
  }
  for (const [name, url] of [['read straight from the source', BASE + 'local/dash/live.mpd'], ['whose host allows nobody else', FILES + 'dash/live.mpd']]) {
    await open(url);
    const s = await until(() => page.evaluate(() => { const v = document.querySelector('#media-container video'); return v && v.currentTime > 1 && v.videoWidth > 0 && getComputedStyle(document.getElementById('loading')).display === 'none' && v.currentTime; }), 30000);
    ok(`a DASH stream ${name} plays`, s, s); await shot('dash');
  }
  await page.evaluate((u) => window.DirRM.load(u, 'After DASH'), FILES + 'movie.mp4');
  ok('a file opened over a DASH stream plays, and the stream is let go', await until(async () => (await st()).t > 1 && page.evaluate(() => !player._dash && !document.querySelector('.dirrm-error-card'))));
  await open(FILES + 'dash/missing.mpd');
  ok('a DASH stream that is not there says so', await until(() => page.evaluate(() => !!document.querySelector('.dirrm-error-card'))));
  console.log('\nViewers');
  for (const [file, sel, text] of [['photo.jpg', '#dirrm-engine img'], ['notes.txt', '[data-dirrm-text]', 'line 12'], ['book.pdf', '.dirrm-pdf-reader canvas'], ['book.epub', '.dirrm-ebook-reader iframe'], ['comic.cbz', '.dirrm-doc img'], ['pack.zip', '.dirrm-doc-entry', 'photo.jpg']]) {
    await open(file);
    const seen = await until(() => page.evaluate((s, t) => [...document.querySelectorAll(s)].some((e) => e.getBoundingClientRect().height > 20 && (e.tagName !== 'IMG' || e.naturalWidth > 0) && (!t || document.querySelector('#dirrm-engine').textContent.includes(t))), sel, text));
    ok(`${file} opens`, seen, (await st())?.type); await sleep(400); await shot(file);
  }
  console.log('\nThe page around it');
  await open(BASE + 'local/movie.mp4'); ok("this site's own file plays without the brain", await until(async () => { const x = await st(); return x?.t > 1 && !x.src.includes('/api/') && x; }));
  for (const mode of ['mini', 'pip', 'theater', 'main']) {
    const before = (await st()).t; await page.evaluate((m) => window.DirRM.setMode(m), mode); await sleep(900);
    const s = await st(), b = await page.evaluate(() => { const r = [...document.querySelectorAll('#dirrm-engine > *')].filter((x) => x.getBoundingClientRect().width > 50 && !/queue/.test(x.className)).map((x) => [x.className, ...['left', 'top', 'right', 'bottom'].map((k) => Math.round(x.getBoundingClientRect()[k]))]); return { ok: r.length && r.every((x) => x[1] >= -1 && x[2] >= -1 && x[3] <= innerWidth + 1 && x[4] <= innerHeight + 1), r }; });
    ok(`${mode}: keeps playing, inside the window`, s.mode === mode && s.t > before && s.pb === 'playing' && b.ok, `${b.ok ? '' : JSON.stringify(b.r)} ${before.toFixed(1)}→${s.t.toFixed(1)}`); await shot('mode-' + mode);
  }
  await page.evaluate((u) => { window.postMessage({ action: 'enqueue', url: u + 'song.mp3', title: 'Next song' }, '*'); }, FILES); await sleep(300);
  await page.evaluate(() => window.DirRMEngine.seekTo(39));
  ok('the queue plays on by itself', await until(async () => { const x = await st(); return x.type === 'audio' && x.t > 0.5; }));
  ok('plays reach the history', events.some((e) => e.event === 'start' && /movie\.mp4/.test(e.url)) && events.some((e) => e.event === 'start' && /song\.mp3/.test(e.url)) && events.some((e) => e.event === 'end'), events.map((e) => e.event + ':' + String(e.url).split('/').pop()).join(' '));
  await page.evaluate(() => window.DirRM.load('https://www.youtube.com/watch?v=aqz-KE-bpKQ', 'YT')); await sleep(800);
  ok('a YouTube link still gets the embed, and the file stops', await page.evaluate(() => !!document.querySelector('.dirrm-embed iframe') && !window.DirRMEngine.store.get().item && getComputedStyle(document.getElementById('dirrm-player')).display !== 'none'));
  await shot('youtube');
  // A provider that answers slowly is not a refusal: hold the frame back past every timer, then let it through.
  await page.evaluate(() => { window.__detect = player.detectEmbed; player.detectEmbed = () => ({ kind: 'YouTube', embedUrl: '/slow-embed' }); });
  await page.evaluate(() => window.DirRM.load('https://www.youtube.com/watch?v=slow0000000', 'Slow'));
  await sleep(16000);
  ok('a slow embed is kept, with a way out under it', await page.evaluate(() => { const i = document.querySelector('.dirrm-embed iframe'), b = document.querySelector('.dirrm-embed-slow'); return !!i && !!b && i.getBoundingClientRect().height > 50 && b.getBoundingClientRect().top >= i.getBoundingClientRect().bottom - 1 && !document.querySelector('.dirrm-info-card'); }));
  ok('once it arrives the notice goes and it stays', await until(() => page.evaluate(() => !!document.querySelector('.dirrm-embed iframe') && !document.querySelector('.dirrm-embed-slow')), 15000));
  await page.evaluate(() => { player.detectEmbed = window.__detect; });
  await page.evaluate((u) => window.DirRM.load(u + 'movie.mp4'), FILES);
  ok('and back to a file', await until(async () => (await st())?.t > 0.5));
  console.log('\nLinks and the queue');
  await open('movie.mp4'); await until(async () => (await st())?.t > 0.3);
  await page.evaluate((u) => { window.__asked = []; addEventListener('message', (e) => { if (e.data?.action === 'queued') window.__asked.push(e.data.title); });
    for (const [x, t] of [[u + 'song.mp3', 'Keep me'], ['javascript:window.__pwned=1//a.mp4', 'Bad']]) window.postMessage({ action: 'enqueue', url: x, title: t }, '*'); }, FILES); await sleep(500);
  ok('a script link is not queued, and nobody is told it was', await page.evaluate(() => window.DirRMEngine.store.get().queue.length === 1 && window.__asked.join() === 'Keep me'), await page.evaluate(() => window.__asked.join()));
  await page.evaluate(() => window.DirRM.load('https://www.youtube.com/watch?v=aqz-KE-bpKQ', 'YT')); await sleep(600);
  ok('the queue survives an embed', await page.evaluate(() => player._queue.map((q) => q.title).join() === 'Keep me' && window.DirRMEngine.store.get().queue.length === 0));
  await page.evaluate((u) => window.DirRM.load(u + 'movie.mp4'), FILES); await until(async () => (await st())?.t > 0.3);
  await page.evaluate(() => window.DirRM.load('javascript:window.__pwned=1//a.mp4', 'Bad')); await sleep(600);
  ok('a script link is refused in plain sight, and the file stops', await page.evaluate(() => !window.__pwned && !window.DirRMEngine.store.get().item && !!document.querySelector('.dirrm-error-card')?.getBoundingClientRect().height && ![...document.querySelectorAll('a')].some((x) => /^javascript:/i.test(x.href))));
  await page.evaluate(() => window.DirRM.load('https://files.test/x.docx?"><img src=x onerror=window.__pwned=1>.glb', 'Bad', 'model')); await sleep(1500);
  ok('an address cannot carry markup into the page', await page.evaluate(() => !window.__pwned && !document.querySelector('img[onerror]')));
  await open('missing.mp4'); ok('a dead link says so', await until(async () => (await st())?.pb === 'error')); await shot('missing');

  console.log('\nNothing touches anything');
  const clash = () => page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 2 && r.height > 2 && c.visibility !== 'hidden' && +c.opacity > 0.05 && c.pointerEvents !== 'none'; };
    const els = [...document.querySelectorAll('#dirrm-engine button, #dirrm-engine [role=slider], #dirrm-engine input')].filter(vis).filter((e) => !e.closest('.dirrm-queue-panel'));
    const bad = [];
    for (const e of els) { const r = e.getBoundingClientRect(); let p = e.parentElement, scrolls = false; while (p) { if (/(auto|scroll)/.test(getComputedStyle(p).overflow)) scrolls = true; p = p.parentElement; }
      if (!scrolls && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) bad.push('off:' + (e.title || e.className)); }
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue;
      const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); const w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
      if (w > 1 && h > 1) bad.push(`${a.title || a.ariaLabel || a.className} × ${b.title || b.ariaLabel || b.className}`); }
    return bad; });
  const long = 'A.Very.Long.Release.Title.That.Never.Ends.2026.Directors.Cut.Remastered.Anniversary.Edition.Part.Two';
  for (const file of ['movie.mp4', 'song.mp3', 'photo.jpg', 'book.pdf', 'notes.txt'])
    for (const size of [[304, 340], [320, 568], [375, 812], [520, 340], [768, 1024], [900, 560], [1280, 800], [1920, 1080]]) {
      await open(file, { title: long + path.extname(file) }, size);
      await until(async () => { const s = await st(); return s && s.resolved !== null && s.type && s.pb !== 'loading'; }, 8000); await sleep(900);
      const c = await clash(); ok(`${file} at ${size.join('×')}`, !c.length, c.slice(0, 4).join(' | ') || undefined); await shot(`fit-${file}-${size[0]}`);
    }
  for (const [w, h] of [[320, 568], [375, 667], [390, 844], [480, 800], [768, 1024], [1280, 800], [1920, 1080]]) {
    await page.setViewport({ width: w, height: h }); await page.goto(BASE + 'dirrm-player.html?url=' + encodeURIComponent('https://www.youtube.com/watch?v=aqz-KE-bpKQ') + '&title=' + long, { waitUntil: 'domcontentloaded' });
    await until(() => page.evaluate(() => !!document.querySelector('.dirrm-embed iframe'))); await sleep(500);
    const c = await page.evaluate(() => { const bad = [], R = (q) => document.querySelector(q).getBoundingClientRect(), bar = R('#titlebar'), t = R('#media-title'), f = R('.dirrm-embed iframe');
      const bs = [...document.querySelectorAll('.dirrm-titlebar-right button, #type-badge')].map((e) => [e.id, e.getBoundingClientRect()]).filter(([, r]) => r.width);
      if (t.width < 60) bad.push('title squeezed to ' + Math.round(t.width));
      const all = [['title', t], ...bs];
      all.forEach(([n, r], i) => { if (r.left < bar.left || r.right > bar.right + 1) bad.push('off:' + n); all.slice(i + 1).forEach(([m, q]) => { if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1) bad.push(n + ' × ' + m); }); });
      if (f.top < bar.bottom - 1) bad.push('frame under the bar');
      for (const e of document.querySelectorAll('#media-container *')) { const r = e.getBoundingClientRect(); if (!e.closest('.dirrm-embed') && r.width > 2 && r.height > 2 && getComputedStyle(e).display !== 'none' && +getComputedStyle(e).opacity > 0.05 && !e.closest('#loading, .dirrm-loading')) bad.push('over the frame: ' + (e.id || e.className)); }
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); ids.forEach((x, i) => { if (ids.indexOf(x) !== i) bad.push('twice: #' + x); });
      return bad; });
    const box = await page.evaluate(() => { const e = document.getElementById('dirrm-player'), r = e.getBoundingClientRect(), s = getComputedStyle(e); return [r.left, r.top, innerWidth - r.right, innerHeight - r.bottom, parseFloat(s.borderTopWidth), parseFloat(s.borderTopLeftRadius)].map(Math.round).join(); });
    ok(`an embed at ${w}×${h} is the window, no box around it`, box === '0,0,0,0,0,0', box);
    ok(`an embed at ${w}×${h}`, !c.length, c.slice(0, 6).join(' | ') || undefined); await shot('embed-' + w);
  }
  for (const size of [[900, 560], [960, 600], [1280, 800], [1920, 1080]]) {
    await open('movie.mp4', {}, size); await until(async () => (await st())?.t > 0.3);
    const share = await page.evaluate(() => document.querySelector('#dirrm-engine video').getBoundingClientRect().width / innerWidth);
    ok(`the picture gets most of a ${size.join('×')} window`, share > 0.6, share.toFixed(2)); await shot('wide-' + size[0]);
  }
  for (const file of ['movie.mp4', 'song.mp3']) for (const [mode, w, h] of [['mini', 380, 320], ['mini', 304, 320], ['mini', 380, 292], ['pip', 320, 214]]) {
    await open(file, {}, [w, h]); await until(async () => (await st())?.t > 0.3); await page.evaluate((m) => window.DirRM.setMode(m), mode); await sleep(700);
    const c = await clash(), full = await page.evaluate(() => { const r = document.querySelector('.dirrm-mini-player, .dirrm-pip-player').getBoundingClientRect(); return r.width === innerWidth && r.height === innerHeight; });
    ok(`${file}, ${mode} card fills a ${w}×${h} frame`, full && !c.length, c.slice(0, 4).join(' | ') || undefined);
  }
  console.log('\nThe floating player other pages open (dirrm-launch.js)');
  for (const [w, h] of [[320, 568], [375, 667], [568, 320], [768, 1024], [1280, 800], [1920, 1080]]) {
    await page.setViewport({ width: w, height: h }); await page.goto(BASE + 'host');
    await page.evaluate((u) => window.dirrmLaunch.open({ url: u, title: 'Movie' }).then((x) => { window.H = x; }), BASE + 'local/movie.mp4');
    const inner = await until(() => page.frames().find((x) => /dirrm-player/.test(x.url())));
    const time = () => inner.evaluate(() => window.DirRMEngine?.store.get().timeSec || 0);
    const box = () => page.evaluate(() => { const b = document.querySelector('iframe').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); });
    ok(`plays at ${w}×${h}`, await until(async () => (await time()) > 0.5));
    const bad = [];
    for (const m of ['mini', 'pip', 'theater', 'main']) {
      await page.evaluate((x) => window.H.setMode(x), m); await sleep(700);
      const b = await box(); if (b[0] < 0 || b[1] < 0 || b[2] > w || b[3] > h || (m === 'theater' && b.join() !== [0, 0, w, h].join())) bad.push(m + ':' + b);
    }
    ok(`every size stays on the screen at ${w}×${h}`, !bad.length, bad.join(' | ') || undefined);
    await inner.evaluate(() => window.DirRM.close());
    ok('closing it leaves nothing behind', await until(() => page.evaluate(() => !document.querySelector('iframe')), 4000));
  }
  ok('no script errors', !errors.length, errors.slice(0, 3).join(' | ') || undefined);
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
