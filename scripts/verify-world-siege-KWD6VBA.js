#!/usr/bin/env node
/* verify-world-siege-KWD6VBA.js — client proof for the siege (task KWD6VBA).
   Loads world.html from this worktree in headless Chromium at 320/375/768/1280/1920:
   C1 launcher collision + reach, C2/C3 open-sheet collision/reach/overflow/44px,
   B1-B7 behaviour (soil ask, guest lane, owner-scoped targeting, 3D health bars,
   server verbs, refusal copy, wreck removal + shards + at-risk loot).
   Negative control: --no-forget (wreck never leaves the scene) must go RED.
   Setup: npm install --no-save puppeteer@23.11.1 or set PUPPETEER to a module path.
   USAGE node scripts/verify-world-siege-KWD6VBA.js   EXITS 0 pass · 1 fail · 2 harness */
'use strict';
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const puppeteer = require(process.env.PUPPETEER || 'puppeteer');

const ROOT = path.resolve(__dirname, '..');
const WIDTHS = (process.env.VERIFY_WIDTHS || '320,375,768,1280,1920').split(',').map(Number);
if (!WIDTHS.every(w => Number.isInteger(w) && w >= 200)) { console.error('HARNESS: VERIFY_WIDTHS must list pixel widths, got ' + process.env.VERIFY_WIDTHS); process.exit(2); }
const HEIGHT = { 320: 568, 375: 812, 768: 1024, 1280: 800, 1920: 1080 };
const OURS = /siege\.js|world-client\.js|foundry\.js/i;

let pass = 0, fail = 0;
const fails = [];
function check(width, id, ok, detail) {
  if (ok) { pass++; console.log(`  PASS ${width} ${id}${detail ? ' — ' + detail : ''}`); }
  else { fail++; fails.push(`${width} ${id}: ${detail || ''}`); console.log(`  FAIL ${width} ${id}${detail ? ' — ' + detail : ''}`); }
}

function freePort() {
  return new Promise((res, rej) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); s.on('error', rej); });
}
async function waitPort(port, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const ok = await new Promise(r => { const c = net.connect(port, '127.0.0.1', () => { c.end(); r(true); }); c.on('error', () => r(false)); });
    if (ok) return true;
    await new Promise(r => setTimeout(r, 150));
  }
  return false;
}
async function until(page, fnSrc, ms, arg) {
  try { await page.waitForFunction(fnSrc, { timeout: ms, polling: 100 }, arg); return true; } catch (_) { return false; }
}
// wait until an element's rect is identical across 4 consecutive frames (its
// transition has settled) — bounded, never a bare sleep
async function settle(page, sel) {
  return until(page, (s) => {
    const el = document.querySelector(s); if (!el) return false;
    const r = el.getBoundingClientRect(); const k = [r.top, r.left, r.width, r.height].map(Math.round).join(',');
    window.__st = window.__st || {};
    const prev = window.__st[s];
    if (prev && prev.k === k) { prev.n++; } else { window.__st[s] = { k, n: 0 }; }
    return window.__st[s].n >= 4;
  }, 8000, sel);
}

// in-page geometry helpers, installed once per page
const GEOM = `
window.__geo = {
  vis(el) {
    if (!el || !el.isConnected) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false;
    let p = el; while (p && p !== document.documentElement) { const c = getComputedStyle(p); if (c.display === 'none' || +c.opacity === 0 || c.visibility === 'hidden') return false; p = p.parentElement; }
    const r = el.getBoundingClientRect(); return r.width * r.height > 0;
  },
  z(el) { let p = el, z = 0; while (p && p !== document.body) { const c = getComputedStyle(p); if (c.position !== 'static' && c.zIndex !== 'auto') { z = +c.zIndex; } p = p.parentElement; } return z; },
  fixedEls() {
    const out = [];
    document.querySelectorAll('body *').forEach(el => { const cs = getComputedStyle(el); if (cs.position === 'fixed' && this.vis(el)) out.push(el); });
    return out;
  },
  inter(a, b) { const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return (x > 0.5 && y > 0.5) ? { w: +x.toFixed(1), h: +y.toFixed(1) } : null; },
  name(el) { return el.id ? '#' + el.id : (el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).join('.') : '')); },
  // scroll each scroll ancestor by hand so el is in view, clip, hit-test
  reach(el) {
    document.documentElement.style.scrollBehavior = 'auto';
    let r = el.getBoundingClientRect();
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/(auto|scroll|hidden)/.test(cs.overflowX + cs.overflowY)) {
        const pr = p.getBoundingClientRect(); r = el.getBoundingClientRect();
        if (p.scrollWidth > p.clientWidth + 1) p.scrollLeft += (r.left - pr.left) - (pr.width - r.width) / 2;
        if (p.scrollHeight > p.clientHeight + 1) p.scrollTop += (r.top - pr.top) - (pr.height - r.height) / 2;
      }
    }
    r = el.getBoundingClientRect();
    let L = Math.max(r.left, 0), T = Math.max(r.top, 0), R = Math.min(r.right, innerWidth), B = Math.min(r.bottom, innerHeight);
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { const pr = p.getBoundingClientRect(); L = Math.max(L, pr.left); T = Math.max(T, pr.top); R = Math.min(R, pr.right); B = Math.min(B, pr.bottom); }
    }
    if (R - L < 1 || B - T < 1) return { ok: false, why: 'clipped to nothing' };
    const cx = (L + R) / 2, cy = (T + B) / 2, hit = document.elementFromPoint(cx, cy);
    return { ok: !!hit && (hit === el || el.contains(hit)), why: hit ? this.name(hit) : 'null', rect: { left: L, top: T, right: R, bottom: B } };
  },
};`;


const CONTROL = process.argv.includes('--no-forget');   // negative control: wreck leaves the piece in the scene

async function runWidth(browser, base, width) {
  const height = HEIGHT[width] || 900;
  const page = await browser.newPage();
  const mobile = width < 720;
  await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + (e && (e.stack || e.message) || e)));
  page.on('console', m => { if (m.type() === 'error') errs.push('console.error: ' + m.text() + ' @' + ((m.location() || {}).url || '')); });
  await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch (_) {} });
  await page.goto(`${base}/world.html`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.evaluate(GEOM);
  const ready = await until(page, () => window.WorldSiege && document.getElementById('sgBtn') && window.VintinuumWorld && window.VintinuumWorld._scene && window.VintinuumWorld._me, 150000);   // software 3D on a busy machine is slow to start
  if (!ready) { console.log(`  HARNESS ${width}: never readied`); errs.slice(0, 6).forEach(e => console.log('    ' + e.slice(0, 200))); await page.close(); return 'unready'; }

  await until(page, () => { const g = window.__geo, v = document.getElementById('veil'), t = document.getElementById('dvToast'); return !(v && g.vis(v)) && !(t && g.vis(t)); }, 20000);

  // The rail re-lays itself for a few seconds after boot; measure it at rest.
  await settle(page, '#sgBtn');
  // ── C1 resting launcher ──
  const rest = await page.evaluate(() => {
    const g = window.__geo, btn = document.getElementById('sgBtn');
    const reach = g.reach(btn); const br = btn.getBoundingClientRect(); const hits = [];
    const others = new Set(g.fixedEls().concat(Array.from(document.querySelectorAll('.dv-launch'))));
    others.forEach(el => { if (el === btn || el.contains(btn) || btn.contains(el) || el.id === 'stage' || el.id === 'dvScrim') return; if (!g.vis(el)) return; const i = g.inter(br, el.getBoundingClientRect()); if (i) hits.push(g.name(el) + ' ' + i.w + 'x' + i.h); });
    return { reach, hits };
  });
  check(width, 'C1 ⚔ launcher collides with nothing', rest.hits.length === 0, rest.hits.join('; ') || 'clean');
  check(width, 'C1 ⚔ launcher hit-test reaches it', rest.reach.ok, rest.reach.why);

  // ── fixtures: a foreign piece and one of mine beside the player ──
  await page.evaluate(() => {
    const W = window.VintinuumWorld, me = W._me;
    W._render = W._render || null;
    W._renderStruct({ id: 90001, owner_id: 999, kind: 'wall', x: me.x + 1.5, y: 0, z: me.z, rot: 0, meta: { piece: 'wall', mat: 'steel' } });
    W._renderStruct({ id: 90002, owner_id: 5, kind: 'floor', x: me.x - 1, y: 0, z: me.z, rot: 0, meta: { piece: 'foundation', mat: 'concrete' } });   // mine is nearer: only ownership can pick the other
    window.__sent = [];
    // covenants-hud.js asks about the ground too, so note which file is asking
    W.send = (m) => { window.__sent.push(Object.assign({ _siege: /siege\.js/.test(new Error().stack) }, m)); return true; };
    window.__barDrawn = id => { let n = 0; W._scene.traverse(o => { if (o.userData && o.userData.siegeBar === String(id)) n++; }); return n; };
  });

  // ── B1 open via real click ──
  // A real click at the launcher's CURRENT centre. Software rendering can stretch a
  // click past draggable.js's 250ms hold (which rightly eats it as a drag), so a
  // click that did not open the sheet is re-aimed, three tries at most.
  let opened = false;
  for (let i = 0; i < 3 && !opened; i++) {
    const at = await page.evaluate(() => { const r = window.__geo.reach(document.getElementById('sgBtn')); return r.ok ? { x: (r.rect.left + r.rect.right) / 2, y: (r.rect.top + r.rect.bottom) / 2 } : null; });
    if (!at) break;
    await page.mouse.click(at.x, at.y);
    opened = await until(page, () => { const s = document.getElementById('sgSheet'); return !!s && s.classList.contains('open'); }, 4000);
  }
  await settle(page, '#sgSheet');
  if (await page.$('#vwg-pill')) await settle(page, '#vwg-pill');
  check(width, 'B1 launcher opens the siege sheet', opened);
  const soilAsk = await page.evaluate(() => window.__sent.some(m => m.t === 'world:soil' && m._siege));
  check(width, 'B1 opening asks the server what ground this is (world:soil)', soilAsk);

  // ── B2 guest lane: honest copy, every raid control disabled ──
  const guest = await page.evaluate(() => ({ g: !!window.VintinuumWorld._guest, soil: document.getElementById('sgSoil').textContent,
    dis: ['sgHit', 'sgCourt', 'sgMend'].map(id => document.getElementById(id).disabled) }));
  check(width, 'B2 guest sees why and cannot wage a siege', guest.g && (/sign in/.test(guest.soil) && guest.dis.every(Boolean)), JSON.stringify(guest));

  // ── become a signed-in raider on blood ground ──
  await page.evaluate(() => {
    const W = window.VintinuumWorld; W._guest = false; W._myUserId = '5';
    window.dispatchEvent(new CustomEvent('vint:world-soil', { detail: { t: 'world:soil:ok', soil: 'march', violence: true, carry: {} } }));
    window.WorldSiege._inject({ t: 'world:state', siege: { hp: { 90002: [80, 200] }, rules: { on: true, reach: 4.5, mendReach: 6, cooldownMs: 1200 } } });
  });
  await new Promise(r => setTimeout(r, 400));
  const armed = await page.evaluate(() => ({ tgt: window.WorldSiege.target(), dis: ['sgHit', 'sgCourt', 'sgMend'].map(id => document.getElementById(id).disabled),
    drawn: [window.__barDrawn(90002), window.__barDrawn(90001)], bars: window.WorldSiege.bars() }));
  check(width, 'B3 target = nearest FOREIGN piece (never my own)', armed.tgt && armed.tgt.id === 90001, JSON.stringify(armed.tgt));
  check(width, 'B3 strike, court and mend all armed in the march', armed.dis.every(d => !d), JSON.stringify(armed.dis));
  check(width, 'B4 a scarred piece (mine, 80/200) wears a 3D health bar; the whole one does not', armed.bars.length === 1 && armed.bars[0] === '90002' && String(armed.drawn) === '1,0', JSON.stringify([armed.bars, armed.drawn]));

  // VintDock lifts the account pill clear on its own beat; give it a bounded wait.
  await until(page, () => { const p = document.getElementById('vwg-pill'), s = document.getElementById('sgSheet'); if (!p || !s) return true; return !window.__geo.inter(p.getBoundingClientRect(), s.getBoundingClientRect()); }, 6000);
  // ── C2/C3 open-sheet geometry (armed state = the busiest layout) ──
  const openGeo = await page.evaluate(() => {
    const g = window.__geo, sheet = document.getElementById('sgSheet'); const sr = sheet.getBoundingClientRect(); const above = [];
    g.fixedEls().forEach(el => { if (el === sheet || sheet.contains(el) || el.contains(sheet) || el.id === 'dvScrim' || el.id === 'stage') return; if (g.z(el) < 1560) return; const i = g.inter(sr, el.getBoundingClientRect()); if (i) above.push(g.name(el) + ' ' + i.w + 'x' + i.h); });
    // Rail launchers lie UNDER an open sheet on today's world (every .dv-sheet,
    // z 1600, is modal over the rail). A fault is one that paints or takes a tap
    // through the sheet, so hit-test the centre of the shared area.
    document.querySelectorAll('#dvRail .dv-launch').forEach(el => { if (!g.vis(el)) return; const q = el.getBoundingClientRect(); const i = g.inter(sr, q); if (!i) return;
      const x = (Math.max(sr.left, q.left) + Math.min(sr.right, q.right)) / 2, y = (Math.max(sr.top, q.top) + Math.min(sr.bottom, q.bottom)) / 2; const hit = document.elementFromPoint(x, y);
      if (hit && (hit === el || el.contains(hit))) above.push(g.name(el) + ' ' + i.w + 'x' + i.h); });
    const ctrls = Array.from(sheet.querySelectorAll('button')); const unreach = [];
    ctrls.forEach(b => { const rr = g.reach(b); if (!rr.ok) unreach.push(g.name(b) + '→' + rr.why); });
    const rects = ctrls.map(b => ({ n: g.name(b), r: b.getBoundingClientRect() })); const pairs = [];
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const x = g.inter(rects[i].r, rects[j].r); if (x) pairs.push(rects[i].n + '×' + rects[j].n + ' ' + x.w + 'x' + x.h); }
    const small = rects.filter(o => o.r.width > 0 && (o.r.width < 43.5 || o.r.height < 43.5)).map(o => o.n + ' ' + o.r.width.toFixed(0) + 'x' + o.r.height.toFixed(0));
    const out = [];
    sheet.querySelectorAll('.dv-body > *, .dv-body button').forEach(el => { const r = el.getBoundingClientRect(); if (r.right > sr.right + 0.5 || r.left < sr.left - 0.5) out.push(g.name(el) + ' ' + Math.round(r.left) + '..' + Math.round(r.right)); });
    const lines = Array.from(sheet.querySelectorAll('.dv-body > *')).map(el => ({ n: g.name(el), r: el.getBoundingClientRect() })).filter(o => o.r.height > 0); const stack = [];
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) { const x = g.inter(lines[i].r, lines[j].r); if (x) stack.push(lines[i].n + '×' + lines[j].n); }
    return { above, unreach, pairs, small, out, stack, n: ctrls.length, inView: sr.top >= -0.5 && sr.bottom <= innerHeight + 0.5 && sr.left >= -0.5 && sr.right <= innerWidth + 0.5 };
  });
  check(width, 'C2 sheet collides with nothing above the scrim', openGeo.above.length === 0, openGeo.above.join('; ') || 'clean');
  check(width, 'C2 sheet sits inside the viewport', openGeo.inView);
  check(width, `C2 all ${openGeo.n} sheet controls reachable`, openGeo.unreach.length === 0, openGeo.unreach.join('; ') || 'all hit');
  check(width, 'C3 no two controls overlap', openGeo.pairs.length === 0, openGeo.pairs.join('; ') || 'clean');
  check(width, 'C3 no two body bands stack', openGeo.stack.length === 0, openGeo.stack.join('; ') || 'clean');
  check(width, 'C3 nothing overflows the sheet horizontally', openGeo.out.length === 0, openGeo.out.join('; ') || 'clean');
  check(width, 'C3 every control ≥44px', openGeo.small.length === 0, openGeo.small.join('; ') || 'all ≥44');

  // ── B5 the hands send the right server verbs ──
  const sent = await page.evaluate(() => {
    window.__sent = [];
    document.getElementById('sgHit').click(); document.getElementById('sgCourt').click(); document.getElementById('sgMend').click();
    return window.__sent;
  });
  check(width, 'B5 strike → world:siege on the foreign piece', sent.some(m => m.t === 'world:siege' && m.id === 90001), JSON.stringify(sent));
  check(width, 'B5 court → world:siege:court on the foreign piece', sent.some(m => m.t === 'world:siege:court' && m.id === 90001));
  check(width, 'B5 mend → world:mend on MY scarred piece', sent.some(m => m.t === 'world:mend' && m.id === 90002));

  // ── B6 a server refusal is spoken in the sheet ──
  const refused = await page.evaluate(() => { window.dispatchEvent(new CustomEvent('vint:world-err', { detail: { t: 'world:err', code: 'piece_on_safe_ground', op: 'siege' } })); return document.getElementById('sgStat').textContent; });
  check(width, 'B6 refusal reason shown (piece_on_safe_ground)', /safe ground/.test(refused), refused);

  // ── B6b one refusal, one voice: no other panel announces a raid refusal ──
  const voices = await page.evaluate(() => {
    const H = window.DirverseHUD, real = H.toast, err = d => window.dispatchEvent(new CustomEvent('vint:world-err', { detail: Object.assign({ t: 'world:err' }, d) }));
    const said = []; let box = document.getElementById('dvToast'); H.toast = t => said.push(t);
    const shown = () => Array.from(document.querySelectorAll('[id*=oast],[class*=oast]')).map(e => e.textContent).join('|');
    const was = shown();
    for (const [op, code] of [['mend', 'cooldown'], ['mend', 'unharmed'], ['siege', 'you_are_on_safe_ground'], ['mend', 'too_far']]) err({ op, code });
    const quiet = said.length === 0 && shown() === was, mendFar = document.getElementById('sgStat').textContent;
    window.dispatchEvent(new CustomEvent('vint:world-siege', { detail: { t: 'world:siege:hit', id: 90002, kind: 'floor', owner: 5, hp: 79, max: 200, dmg: 1, by: 'you', byUser: '5' } }));
    const cleared = document.getElementById('sgStat').textContent === '';
    window.WorldSiege.close(); err({ op: 'court', code: 'too_far' }); const closed = said.length; window.WorldSiege.open();
    err({ code: 'cooldown' }); const others = said.length > closed || shown() !== was; H.toast = real;
    return { quiet, mendFar, cleared, closed, others };
  });
  check(width, 'B6 a raid refusal is said once, by the siege alone, and other refusals still speak', voices.quiet && voices.closed === 1 && voices.others, JSON.stringify(voices));
  check(width, 'B6 mending names its own reach, and a landed blow clears the old refusal', /6m/.test(voices.mendFar) && voices.cleared, JSON.stringify(voices));

  // ── B8 travel with the sheet open: the last world's blood ground must not follow you ──
  // A stand-in socket delivers server frames, so B8 and B7 run through world-client's
  // real message handler instead of repeating what it is supposed to do.
  const trip = await page.evaluate(async () => {
    const W = window.VintinuumWorld, S = window.WorldSiege, me = W._me, realFetch = window.fetch;
    window.fetch = (u, o) => /\/api\/world\/hello/.test(String(u)) ? Promise.reject(new Error('offline')) : realFetch(u, o);
    localStorage.setItem('vint_access_token', 'verifier');
    window.WebSocket = class { constructor() { this.readyState = 1; window.__ws = this; } send() {} close() {} };
    window.__sent = [];
    W.travelTo('verifier-b');
    const put = (id, owner, dx) => W._renderStruct({ id, owner_id: owner, kind: owner === 5 ? 'floor' : 'wall', x: me.x + dx, y: 0, z: me.z, rot: 0, meta: { piece: owner === 5 ? 'foundation' : 'wall', mat: 'steel' } });
    put(90003, 999, 4.7);
    const far = S.target();                    // 4.7m: the server refuses anything past 4.5m
    W.removeStruct(90003);
    put(90001, 999, 1.5); put(90002, 5, -1);
    await new Promise(r => setTimeout(r, 400));
    const off = ['sgHit', 'sgCourt'].map(id => document.getElementById(id).disabled), text = document.getElementById('sgSoil').textContent, near = S.target();
    const asks = () => window.__sent.filter(m => m.t === 'world:soil' && m._siege).length;
    for (let i = 0; i < 90 && !(window.__ws && asks() >= 2); i++) await new Promise(r => setTimeout(r, 100));
    return { far, near, off, text, asked: asks(), socket: !!(window.__ws && window.__ws.onmessage) };
  });
  check(width, 'B8 after travel, strike and court stay off until the new ground is known', !!trip.near && trip.off.every(Boolean) && !/march/.test(trip.text), JSON.stringify(trip));
  check(width, 'B8 after travel, the open sheet asks what the new ground is, and asks again with no answer', trip.asked >= 2 && trip.socket, trip.asked + ' asks');
  check(width, 'B8 a piece past the server reach is never a target', trip.far === null, JSON.stringify(trip.far));
  const shake = await page.evaluate(async () => {
    const W = window.VintinuumWorld, say = m => window.__ws.onmessage({ data: JSON.stringify(m) });
    const mesh = W.structList().find(s => String(s.id) === '90001').mesh, x = mesh.position.x, z = mesh.position.z;
    const hit = hp => say({ t: 'world:siege:hit', id: 90001, kind: 'wall', owner: 999, hp, max: 180, dmg: 1, by: 'you', byUser: '5' });
    let shook = true;
    for (const hp of [179, 178, 177, 176]) { hit(hp); shook = shook && !!mesh._sgShake; await new Promise(r => setTimeout(r, 90)); }
    for (let i = 0; i < 600 && mesh._sgShake; i++) await new Promise(r => setTimeout(r, 50));   // to rest, however slow the frames
    return { shook, rested: !mesh._sgShake, dx: mesh.position.x - x, dz: mesh.position.z - z };
  });
  check(width, 'B8 a piece struck four times fast shakes, then rests exactly where it stood', shake.shook && shake.rested && shake.dx === 0 && shake.dz === 0, JSON.stringify(shake));

  // ── B7 hit → bar appears; wreck → piece leaves the scene, bar freed, shards burst ──
  const flow = await page.evaluate(async (control) => {
    const S = window.WorldSiege, W = window.VintinuumWorld, say = m => window.__ws.onmessage({ data: JSON.stringify(m) });
    say({ t: 'world:siege:hit', id: 90001, kind: 'wall', owner: 999, hp: 168, max: 180, dmg: 12, by: 'you', byUser: '5' });
    const afterHit = S.bars().slice().sort(), barDrawn = window.__barDrawn(90001);
    let shardsBefore = 0; W._scene.traverse(o => { if (o.isMesh && o.geometry && o.geometry.type === 'BoxGeometry' && o.geometry.parameters && o.geometry.parameters.width === 0.18) shardsBefore++; });
    say({ t: 'world:siege:hit', id: 90001, kind: 'wall', owner: 999, hp: 0, max: 180, dmg: 12, by: 'you', byUser: '5', wrecked: true });
    const piece = W.structList().find(s => String(s.id) === '90001'), mesh = piece && piece.mesh;
    const drawn = () => { let hit = false; W._scene.traverse(o => { if (o === mesh) hit = true; }); return hit; };
    const before = !!mesh && drawn();
    if (control) W.removeStruct = () => {};   // the real handler must be what removes it
    say({ t: 'world:struct:gone', id: 90001, by: 'you' });
    // counted in the same task as the burst: one slow software frame outlives a shard
    let shards = 0; W._scene.traverse(o => { if (o.isMesh && o.geometry && o.geometry.type === 'BoxGeometry' && o.geometry.parameters && o.geometry.parameters.width === 0.18) shards++; });
    const inScene = W.structList().some(s => String(s.id) === '90001');
    const stillDrawn = drawn();
    say({ t: 'world:siege:loot', id: 90001, kind: 'wall', drop: 1, carry: { strand: 1 }, atRisk: true });
    await new Promise(r => setTimeout(r, 350));
    return { afterHit, barDrawn, barLeft: window.__barDrawn(90001), bars: S.bars(), before, inScene, stillDrawn, shards: shards - shardsBefore, carry: document.getElementById('sgCarry').textContent, log: document.getElementById('sgLog').textContent };
  }, CONTROL);
  check(width, 'B7 a hit raises a health bar over the struck piece', flow.afterHit.indexOf('90001') >= 0 && flow.barDrawn === 1, JSON.stringify(flow.afterHit));
  check(width, 'B7 a wrecked piece was standing, then leaves the scene and the structure list', flow.before && !flow.inScene && !flow.stillDrawn, JSON.stringify({ before: flow.before, inScene: flow.inScene, stillDrawn: flow.stillDrawn }));
  check(width, 'B7 its health bar is freed', flow.bars.indexOf('90001') < 0 && flow.barLeft === 0, JSON.stringify(flow.bars));
  check(width, 'B7 the wreck bursts into 14 shards', flow.shards === 14, String(flow.shards));
  check(width, 'B7 loot is named AT RISK until banked', /at risk/i.test(flow.carry) && /wrecked a wall/.test(flow.log), flow.carry + ' | ' + flow.log);

  // Change sheets while the outgoing panel is still on screen. A closed
  // sheet must neither paint over the next one nor intercept its clicks.
  const swap = await page.evaluate(() => {
    const arcade = document.getElementById('arBtn');
    if (!arcade) return { missing: 'arBtn' };
    const siege = document.getElementById('sgSheet');
    arcade.click();
    const panel = document.getElementById('arSheet');
    if (!panel) return { missing: 'arSheet' };
    const first = panel.classList.contains('open') && !siege.classList.contains('open') && !window.__geo.vis(siege);
    window.WorldSiege.open();
    const second = siege.classList.contains('open') && !panel.classList.contains('open') && !window.__geo.vis(panel);
    return { first, second };
  });
  check(width, 'C4 arcade and siege never paint over one another on switch', swap.first && swap.second, JSON.stringify(swap));

  // The Court and Reckoning sheets carry their own ids, not .dv-sheet. Mid-slide, they must go too.
  const own = await page.evaluate(() => ['ctSheet', 'rkSheet'].map(id => {
    const real = document.getElementById(id), el = real || document.body.appendChild(Object.assign(document.createElement('div'), { id, textContent: 'x' }));
    el.style.transform = 'none'; const seen = window.__geo.vis(el); el.style.transform = ''; if (!real) el.remove(); return id + (seen ? ' visible' : ' hidden'); }));
  check(width, 'C4 a closing Court or Reckoning sheet never paints over the siege', own.every(s => / hidden$/.test(s)), own.join(', '));

  // Owner in the room gets one notice of a wreck; an owner elsewhere still gets theirs. The log keeps its scroll.
  const told = await page.evaluate(async () => {
    const H = window.DirverseHUD, real = H.toast, said = []; H.toast = t => said.push(t);
    const say = m => window.__ws.onmessage({ data: JSON.stringify(m) });
    say({ t: 'world:siege:hit', id: 90002, kind: 'floor', owner: 5, hp: 0, max: 200, dmg: 12, by: 'bob', wrecked: true });
    say({ t: 'world:siege:lost', id: 90002, kind: 'floor', by: 'bob' });
    const here = said.length; say({ t: 'world:siege:lost', id: 90009, kind: 'wall', by: 'bob' }); H.toast = real;
    const row = document.getElementById('sgLog').firstElementChild; await new Promise(r => setTimeout(r, 900));
    return { here, away: said.length - here, same: !!row && row === document.getElementById('sgLog').firstElementChild };
  });
  check(width, 'B9 one wreck, one notice, in the room or away from it', told.here === 1 && told.away === 1, JSON.stringify(told));
  check(width, 'B9 the log is not rebuilt while nothing changes', told.same);

  // ── B10 a name from another player is text, never markup ──
  const name = await page.evaluate(async () => {
    window.__ws.onmessage({ data: JSON.stringify({ t: 'world:siege:hit', id: 90002, kind: 'floor', owner: 5, hp: 70, max: 200, dmg: 1, by: '<img src=x id=sgPwn>', byUser: '9' }) });
    await new Promise(r => setTimeout(r, 400));
    return { made: !!document.getElementById('sgPwn'), text: document.getElementById('sgLog').textContent };
  });
  check(width, 'B10 a hostile player name stays text', !name.made && name.text.includes('<img src=x id=sgPwn>'), JSON.stringify(name));

  // ── B11 the socket drops, a piece falls meanwhile, the socket returns ──
  const back = await page.evaluate(async () => {
    const W = window.VintinuumWorld, me = W._me, old = window.__ws, ids = () => W.structList().map(s => +s.id).sort();
    const row = (id, dx) => ({ id, owner_id: 999, kind: 'wall', x: me.x + dx, y: 0, z: me.z, rot: 0, meta: { piece: 'wall', mat: 'steel' } });
    W._renderStruct(row(90011, 1)); W._renderStruct(row(90012, 2));
    old.onclose();
    for (let i = 0; i < 80 && window.__ws === old; i++) await new Promise(r => setTimeout(r, 100));
    const say = m => window.__ws.onmessage({ data: JSON.stringify(m) });
    say({ t: 'world:struct', struct: row(90013, 3) });              // placed after we returned, before the list
    say({ t: 'world:state', structures: [row(90012, 2)], siege: { hp: {} } });
    const first = ids(), target = window.WorldSiege.target();
    say({ t: 'world:state', structures: [], siege: { hp: {} } });   // a later list never clears the room
    return { returned: window.__ws !== old, first, later: ids(), target: target && target.id };
  });
  check(width, 'B11 a piece wrecked while the socket was down is gone after reconnecting', back.returned && String(back.first) === '90012,90013' && back.target === 90012 && String(back.later) === '90012,90013', JSON.stringify(back));

  const mine = errs.filter(e => OURS.test(e));
  check(width, 'A3 no page errors from touched files', mine.length === 0, mine.length ? mine.slice(0, 3).join(' | ').slice(0, 500) : `clean (${errs.length} unrelated)`);
  await page.close();
  return 'ok';
}

// The kill switch, run from the real file: off when thrown or unreadable, on otherwise.
function checkSwitch() {
  const src = require('fs').readFileSync(path.join(ROOT, 'body/world/siege.js'), 'utf8');
  const fn = src.slice(src.indexOf('function enabled()'), src.indexOf('if (!enabled())'));
  const run = (search, getItem) => require('vm').runInNewContext(fn + ';enabled()', { URLSearchParams, location: { search }, localStorage: { getItem } });
  const got = [run('', () => null), run('', () => '0'), run('?siege=0', () => null), run('', () => { throw new Error('unreadable'); })];
  check('all', 'K1 kill switch: on by default, off when thrown or unreadable', String(got) === 'true,false,false,false', String(got));
}

// and the real page with the switch thrown: no module, no launcher
async function checkSwitchedOff(browser, base) {
  const page = await browser.newPage();
  await page.goto(`${base}/world.html?siege=0`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  const rail = await until(page, () => document.querySelectorAll('#dvRail .dv-launch').length > 3, 150000);
  await new Promise(r => setTimeout(r, 1500));
  const got = await page.evaluate(() => ({ module: !!window.WorldSiege, button: !!document.getElementById('sgBtn') }));
  check('all', 'K2 ?siege=0 leaves no raid module and no launcher on the page', rail && !got.module && !got.button, JSON.stringify(got));
  await page.close();
}

(async () => {
  checkSwitch();
  const port = await freePort();
  const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  const kill = () => { try { srv.kill('SIGTERM'); } catch (_) {} };
  process.on('exit', kill);
  if (!(await waitPort(port, 8000))) { console.log('HARNESS: http.server did not start'); kill(); process.exit(2); }
  const base = `http://127.0.0.1:${port}`;
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let unready = 0;
  try {
    await checkSwitchedOff(browser, base);
    for (const w of WIDTHS) {
      console.log(`── ${w}px ──`);
      const r = await runWidth(browser, base, w);
      if (r === 'unready') unready++;
    }
  } finally { await browser.close(); kill(); }
  console.log(`\n${pass}/${pass + fail} pass` + (fail ? `\nFAILURES:\n  ${fails.join('\n  ')}` : '') + (unready ? `\n${unready} width(s) never readied` : ''));
  process.exit(unready && !fail ? 2 : (fail ? 1 : 0));
})().catch(e => { console.error('HARNESS crash:', e); process.exit(2); });
