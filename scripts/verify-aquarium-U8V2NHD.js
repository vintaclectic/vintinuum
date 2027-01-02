#!/usr/bin/env node
/* verify-aquarium-U8V2NHD.js: aquarium.html against a mocked API in real Chromium.
   At 320/375/768/1280/1920: the tank fills from REST with the stream refused, a
   burst of events never freezes the page, no bubble leaves the box or touches the
   caption, and the empty state never sits on live bubbles.
   Control: AQUARIUM_FILE=<other aquarium.html> runs the same checks on that file.
   Setup: npm install --no-save puppeteer@23.11.1 or set PUPPETEER to a module path.
   USAGE node scripts/verify-aquarium-U8V2NHD.js   EXITS 0 pass, 1 fail */
'use strict';
const fs = require('fs'), path = require('path');
const puppeteer = require(process.env.PUPPETEER || 'puppeteer');
const FILE = process.env.AQUARIUM_FILE || path.resolve(__dirname, '..', 'aquarium.html');
const HTML = fs.readFileSync(FILE, 'utf8');
const SIZES = [[320, 568], [375, 812], [768, 1024], [1280, 800], [1920, 1080]];
const LONG = 'A thought that keeps going long enough to wrap over several lines on a narrow phone, so the box has to hold it. ';
const T0 = Date.now();   // one thought keeps one timestamp across replies, as stored rows do
const ev = i => ({ type: 'subconscious_thought', content: `${i} ${LONG.repeat(1 + (i % 2))}`, emotion_tags: ['serotonin'], intensity: 0.6, occurred_at: T0 - i * 1000 });
let pass = 0, fail = 0;
const check = (w, name, ok, why) => { ok ? pass++ : fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${w} ${name}${why ? ': ' + why : ''}`); };
const limit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('page frozen for ' + ms + 'ms')), ms))]);

(async () => {
  for (const [w, h] of SIZES) {
    const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const page = await browser.newPage();
    let recent = [0, 1, 2, 3, 4, 5].map(ev);
    const errs = []; page.on('pageerror', e => errs.push(String(e.message)));
    await page.setViewport({ width: w, height: h, isMobile: w < 720, hasTouch: w < 720 });
    await page.setRequestInterception(true);
    page.on('request', r => {
      const u = r.url();
      if (u === 'http://tank.test/aquarium.html') return r.respond({ contentType: 'text/html', body: HTML });
      if (u.includes('/api/aquarium/recent')) return r.respond({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ events: recent }) });
      r.abort();                                   // the stream itself, and every other host, is refused
    });
    try {
      await page.goto('http://tank.test/aquarium.html', { waitUntil: 'domcontentloaded' });
      const filled = await page.waitForFunction(() => document.querySelectorAll('.bubble').length > 0, { timeout: 5000 }).then(() => true, () => false);
      check(w, 'fills from REST while the stream is refused', filled);
      // eight more at once, while bubbles are still fading: what a reconnect delivers
      let froze = '';
      await limit(page.evaluate(evs => { evs.forEach(e => addBubble(e)); }, [10, 11, 12, 13, 14, 15, 16, 17].map(ev)), 5000).catch(e => { froze = e.message; });
      check(w, 'a burst of 8 never freezes the page', !froze, froze);
      if (froze) { await browser.close().catch(() => {}); continue; }
      await new Promise(r => setTimeout(r, 1500));
      const g = await page.evaluate(() => {
        setReconnecting(true);
        const cap = document.getElementById('caption-text') || document.querySelector('.bottom-caption'), c = (cap.closest('.bottom-caption') || cap).getBoundingClientRect();
        const clip = document.querySelector('.bubble-stream').getBoundingClientRect();
        // Unclipped: a bubble cut by the box edge is a fault even though the box hides the rest.
        const live = [...document.querySelectorAll('.bubble:not(.fading)')].map(b => b.getBoundingClientRect());
        const cut = live.filter(r => r.top < clip.top - 0.5 || r.bottom > clip.bottom + 0.5).length;
        const vis = [...document.querySelectorAll('.bubble')].map(b => { const r = b.getBoundingClientRect(); return { t: Math.max(r.top, clip.top), b: Math.min(r.bottom, clip.bottom), l: r.left, r: r.right }; }).filter(r => r.b > r.t);
        const e = document.querySelector('.empty-state');
        return { n: vis.length, live: live.length, cut, clipTop: clip.top, out: vis.filter(r => r.l < -0.5 || r.r > innerWidth + 0.5).length, hitCaption: vis.filter(r => r.b > c.top + 0.5).length,
          empty: !!e && getComputedStyle(e).display !== 'none', sx: document.documentElement.scrollWidth - innerWidth };
      });
      check(w, 'bubbles on screen, box starts inside the viewport', g.n > 0 && g.clipTop >= -0.5, `${g.n} bubbles, box top ${Math.round(g.clipTop)}`);
      check(w, 'every live bubble is whole inside the box', g.live > 0 && g.cut === 0, `${g.cut} of ${g.live} cut`);
      check(w, 'no bubble off the sides, no sideways scroll', g.out === 0 && g.sx <= 0);
      check(w, 'no bubble touches the caption', g.hitCaption === 0, `${g.hitCaption}`);
      check(w, 'empty state hidden over live bubbles while reconnecting', !g.empty);
      // hidden tab: a retry already waiting must not reopen the stream. Timers are real, so this waits one out.
      const quiet = await page.evaluate(async () => {
        let opened = 0; const Real = window.EventSource; window.EventSource = class { constructor() { opened++; } addEventListener() {} close() {} };
        scheduleReconnect();
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'));
        await new Promise(r => setTimeout(r, RECONNECT_DELAY_MS + 800));
        const whileHidden = opened;
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'));
        const back = opened; window.EventSource = Real; return { whileHidden, back };
      });
      check(w, 'hidden tab opens no stream, coming back opens one', quiet.whileHidden === 0 && quiet.back === 1, JSON.stringify(quiet));
      // The stream shows 31, then one poll (run at once, not after 12s) returns 31, the
      // six already shown, and 30. Only 30 is new.
      recent = [30, 31, 0, 1, 2, 3, 4, 5].map(ev);
      const poll = await page.evaluate(async live => {
        const got = [], add = window.addBubble, every = window.setInterval; window.addBubble = e => { got.push(parseInt(e.content, 10)); add(e); };
        const Real = window.EventSource; window.EventSource = class { addEventListener() {} close() {} };
        connect(); es.onmessage({ data: JSON.stringify(live) }); es.onmessage({ data: JSON.stringify(live) }); window.EventSource = Real;
        const streamed = got.splice(0);
        // A stream that opens and drops twice without a thought must start the poll by itself.
        let tick = null; window.setInterval = f => { tick = f; return 1; };
        window.EventSource = class { addEventListener() {} close() {} };
        const drop = () => { connect(); es.onopen(); es.onmessage({ data: '{"type":"connected"}' }); es.onerror(); };
        drop(); const early = !!tick; drop(); const started = !!tick;
        window.setInterval = every; if (tick) await tick();
        const polled = got.splice(0);
        connect(); es.onopen(); const kept = pollTimer !== null;
        es.onmessage({ data: '{"type":"heartbeat"}' }); const stopped = pollTimer === null; pollTimer = null;
        // a quiet mind: the server sends an old thought again once the tank has emptied
        document.querySelectorAll('.bubble').forEach(b => b.remove()); es.onmessage({ data: JSON.stringify(live) });
        window.EventSource = Real; window.addBubble = add; return { early, started, kept, stopped, streamed, polled, refilled: got };
      }, ev(31));
      check(w, 'the stream shows a thought once', String(poll.streamed) === '31', JSON.stringify(poll));
      check(w, 'two dropped streams start the poll, one does not', poll.started && !poll.early, JSON.stringify(poll));
      check(w, 'the poll runs until the stream delivers, not merely opens', poll.kept && poll.stopped, JSON.stringify(poll));
      check(w, 'the fallback poll shows the new thought and repeats none', String(poll.polled) === '30', JSON.stringify(poll.polled));
      check(w, 'an emptied tank takes an old thought the stream sends again', String(poll.refilled) === '31', JSON.stringify(poll.refilled));
      check(w, 'no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
    } finally { await browser.close().catch(() => {}); }
  }
  console.log(`\n${pass}/${pass + fail} pass`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('HARNESS', e); process.exit(2); });
