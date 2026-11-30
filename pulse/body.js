/* Vintinuum Pulse — the body link (2026-11-30). Folds phone.html's sense organs into Pulse so phone.html can
 * retire: motion, orientation, battery, ambient light, network and (only if you allowed "Where you are")
 * location are summarised into one frame a minute → POST /api/body/sensor-frame, and the phone sends the
 * brain a quiet auto-pulse on its own (battery low, screen off, a check-in every 15 min) → /api/life/pulse.
 * Everything is OFF until you turn it on in ⚙, and one tap turns it off again. "Keep screen on" holds a
 * wake lock while Pulse is open and visible. Raw sensor events never leave the phone — only the digest. */
(() => {
'use strict';
const P = () => window.VintPulse;                 // api(), toast() from app.js
const LS = {
  get: k => { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } },
  set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (_) {} },
};
const KEY = { body: 'vint_body_link', awake: 'vint_keep_awake' };
const PULSE_EVERY = 15 * 60e3, AUTO_GAP = 5 * 60e3, FRAME_EVERY = 60e3;
const s = { on: false, arousal: 0, battery: null, charging: null, lowSent: false, lastAuto: 0, loc: null, timers: [], watch: null };

// ── the one-minute digest (same fields phone.html sent) ──────────────────────
let start = Math.floor(Date.now() / 1000), buf = fresh(), visSince = document.hidden ? null : Date.now(), visMs = 0;
function fresh() { return { m: { sum: 0, peak: 0, n: 0 }, o: { down: 0, n: 0 }, l: { sum: 0, n: 0 }, b: { start: null, last: null, ch: null }, net: { n: 0, on: 0, type: null }, g: { last: null, km: 0, acc: 0, accN: 0 } }; }
function hav(a, b, c, d) { const R = 6371, r = x => x * Math.PI / 180; const x = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }
function activity(vr) {
  const avg = buf.m.n ? buf.m.sum / buf.m.n : 0, peak = buf.m.peak, down = buf.o.n ? buf.o.down / buf.o.n : 0;
  const dark = buf.l.n ? buf.l.sum / buf.l.n < 5 : false;
  if (avg < 0.3 && peak < 1 && (down > 0.5 || dark) && vr < 0.1) return 'sleeping';
  if (avg < 0.4 && peak < 2) return 'still';
  if (avg < 1.2) return 'sitting';
  if (avg < 3) return 'walking';
  if (peak > 6) return 'transit';
  return 'active';
}
async function flush() {
  const now = Date.now(), end = Math.floor(now / 1000);
  if (end <= start) return;
  let vis = visMs; if (visSince != null) vis += now - visSince;
  const vr = Math.max(0, Math.min(1, vis / Math.max(1, (end - start) * 1000)));
  const empty = !buf.m.n && !buf.o.n && !buf.l.n && !buf.g.last && buf.b.start == null;
  const frame = {
    window_start: start, window_end: end,
    motion_avg: buf.m.n ? buf.m.sum / buf.m.n : null, motion_peak: buf.m.n ? buf.m.peak : null, motion_samples: buf.m.n,
    face_down_ratio: buf.o.n ? buf.o.down / buf.o.n : null,
    battery_level_start: buf.b.start, battery_level_end: buf.b.last, battery_charging: buf.b.ch,
    ambient_lux_avg: buf.l.n ? buf.l.sum / buf.l.n : null,
    network_type: buf.net.type, online_ratio: buf.net.n ? buf.net.on / buf.net.n : (navigator.onLine ? 1 : 0),
    distance_km: buf.g.km > 0 ? buf.g.km : null, accuracy_avg: buf.g.accN ? buf.g.acc / buf.g.accN : null,
    activity: activity(vr), visible_ratio: vr,
    source: matchMedia('(display-mode: standalone)').matches ? 'pulse-pwa' : 'pulse-web', client_id: 'sf-' + start,
  };
  start = end; buf = fresh(); visMs = 0; visSince = document.hidden ? null : Date.now();
  if (empty || !navigator.onLine || !P()) return;
  try { await P().api('/api/body/sensor-frame', { method: 'POST', json: frame }); } catch (_) { /* frames are ephemeral */ }
}
document.addEventListener('visibilitychange', () => {
  const now = Date.now();
  if (document.hidden) { if (visSince != null) { visMs += now - visSince; visSince = null; } if (s.on) auto('sleep', 'Screen off — entering sleep', 0, 0.1); }
  else visSince = now;
  if (!document.hidden) holdAwake();
});

// ── auto-pulses (quiet, debounced) ────────────────────────────────────────────
function act() { const a = s.arousal; return a < 0.1 ? 'resting' : a < 0.3 ? 'sitting' : a < 0.6 ? 'walking' : 'active'; }
async function auto(type, title, mood, energy) {
  if (!s.on || !P()) return;
  if (Date.now() - s.lastAuto < AUTO_GAP && type !== 'battery_low') return;
  s.lastAuto = Date.now();
  const body = { pulse_type: type, title, body: null, mood_score: mood ?? null, energy_level: energy ?? s.battery,
    location: s.loc ? `${s.loc.lat.toFixed(4)},${s.loc.lon.toFixed(4)}` : null, activity: act(), tags: ['phone', 'auto', type] };
  try { await P().api('/api/life/pulse', { method: 'POST', json: body }); } catch (_) {}
}

// ── sensors ──────────────────────────────────────────────────────────────────
function onMotion(e) {
  const a = e.accelerationIncludingGravity || {};
  const mag = Math.sqrt((a.x || 0) ** 2 + (a.y || 0) ** 2 + ((a.z || 0) - 9.8) ** 2);
  s.arousal = Math.max(0, Math.min(1, mag / 8));
  const now = Date.now(); if (now - (onMotion.t || 0) > 200) { onMotion.t = now; buf.m.sum += mag; buf.m.peak = Math.max(buf.m.peak, mag); buf.m.n++; }
}
function onOrient(e) { const now = Date.now(); if (now - (onOrient.t || 0) > 500) { onOrient.t = now; buf.o.n++; if (Math.abs(e.beta || 0) > 150) buf.o.down++; } }
async function needsMotionAsk() { return typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function'; }
async function askMotion() {          // iOS: must run inside the tap that turned the link on
  try {
    if (await needsMotionAsk()) { if ((await DeviceMotionEvent.requestPermission()) !== 'granted') return false; }
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') await DeviceOrientationEvent.requestPermission().catch(() => {});
    return true;
  } catch (_) { return false; }
}
async function startSensors() {
  window.addEventListener('devicemotion', onMotion);
  window.addEventListener('deviceorientation', onOrient);
  try {
    const b = navigator.getBattery && await navigator.getBattery();
    if (b) {
      const up = () => {
        s.battery = b.level; s.charging = b.charging;
        if (buf.b.start == null) buf.b.start = b.level; buf.b.last = b.level; buf.b.ch = b.charging;
        if (b.level <= 0.15 && !b.charging && !s.lowSent) { s.lowSent = true; auto('battery_low', 'Battery critically low', -0.3, b.level); }
        if (b.charging || b.level > 0.2) s.lowSent = false;
      };
      b.addEventListener('levelchange', up); b.addEventListener('chargingchange', up); up();
    }
  } catch (_) {}
  if ('AmbientLightSensor' in window) { try { const l = new AmbientLightSensor(); l.addEventListener('reading', () => { buf.l.sum += l.illuminance; buf.l.n++; }); l.start(); s.light = l; } catch (_) {} }
  const c = navigator.connection; const net = () => { buf.net.n++; if (navigator.onLine) buf.net.on++; if (c) buf.net.type = c.effectiveType || c.type || null; };
  if (c) c.addEventListener('change', net);
  s.timers.push(setInterval(net, 10e3)); net();
  // location only when "Where you are" is already allowed — the link never asks for it on its own
  try {
    const g = await navigator.permissions.query({ name: 'geolocation' });
    if (g.state === 'granted') s.watch = navigator.geolocation.watchPosition((p) => {
      const { latitude: lat, longitude: lon, accuracy } = p.coords;
      if (buf.g.last) { const d = hav(buf.g.last.lat, buf.g.last.lon, lat, lon); if (d * 1000 > 5) buf.g.km += d; }
      buf.g.last = { lat, lon }; if (typeof accuracy === 'number') { buf.g.acc += accuracy; buf.g.accN++; }
      s.loc = { lat, lon };
    }, () => {}, { maximumAge: 60e3, timeout: 30e3 });
  } catch (_) {}
  s.timers.push(setInterval(flush, FRAME_EVERY));
  s.timers.push(setInterval(() => { if (!document.hidden) auto('periodic', 'Periodic check-in'); }, PULSE_EVERY));
  window.addEventListener('pagehide', flush);
}
function stopSensors() {
  window.removeEventListener('devicemotion', onMotion); window.removeEventListener('deviceorientation', onOrient);
  s.timers.forEach(clearInterval); s.timers = [];
  if (s.watch != null) { try { navigator.geolocation.clearWatch(s.watch); } catch (_) {} s.watch = null; }
  if (s.light) { try { s.light.stop(); } catch (_) {} s.light = null; }
  window.removeEventListener('pagehide', flush);
}

// ── wake lock ────────────────────────────────────────────────────────────────
let lock = null;
async function holdAwake() {
  if (LS.get(KEY.awake) !== 'on' || document.hidden || lock || !('wakeLock' in navigator)) return;
  try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch (_) { lock = null; }
}
async function dropAwake() { if (lock) { try { await lock.release(); } catch (_) {} lock = null; } }

// ── public: what ⚙ shows and toggles ─────────────────────────────────────────
const VintBody = {
  rows: [['body', 'Feel your body'], ['awake', 'Keep screen on']],
  state(k) {
    if (k === 'body') return LS.get(KEY.body) === 'on' ? 'on' : 'off';
    if (k === 'awake') return !('wakeLock' in navigator) ? 'unsupported' : LS.get(KEY.awake) === 'on' ? 'on' : 'off';
    return 'unknown';
  },
  async toggle(k) {
    if (k === 'body') {
      if (LS.get(KEY.body) === 'on') { LS.set(KEY.body, ''); s.on = false; stopSensors(); await flush(); return 'off'; }
      if (!(await askMotion())) return 'denied';
      LS.set(KEY.body, 'on'); s.on = true; await startSensors(); return 'on';
    }
    if (k === 'awake') {
      if (LS.get(KEY.awake) === 'on') { LS.set(KEY.awake, ''); await dropAwake(); return 'off'; }
      LS.set(KEY.awake, 'on'); await holdAwake(); return 'on';
    }
  },
  _test: { flush, auto, activity: () => activity(1), buf: () => buf, state: s },
};
window.VintBody = VintBody;
// resume after a reload when it was left on (iOS keeps the motion grant per site)
if (LS.get(KEY.body) === 'on') { s.on = true; startSensors(); }
holdAwake();
})();
