/* dirrm-resume.js — the canonical player remembers the spot (task 22J47RT).
   Port of DIRRM_NOW from the Council Task Board (NCC8UZ6), run inside the player so
   the standalone page and every surface that embeds it share one implementation.
   Video, audio, YouTube/Vimeo/SoundCloud, PDF and text come back where they were.
   A finished or explicitly closed item is forgotten. Stored only in this browser. */
(function () {
  'use strict';
  const p = typeof player === 'undefined' ? null : player;
  if (!p) return;
  // The task board keeps its own record of this player; two would fight.
  try { if (window.parent !== window && window.parent.document.getElementById('dirrmWin')) return; } catch {}

  const POS = 'vint:dirrm:pos', TAB = 'vint:dirrm:tab';
  const TTL = 7 * 24 * 3600 * 1000, KEEP = 100, GIVE_UP_MS = 60000;
  const top_ = window.parent === window;
  const reloaded = (() => {
    const type = w => { try { return w.performance.getEntriesByType('navigation')[0].type; } catch { return ''; } };
    return ['reload', 'back_forward'].includes(type(window.top === window ? window : window.parent));
  })();
  const json = (s, k) => { try { return JSON.parse(window[s].getItem(k)); } catch { return null; } };
  const save = (s, k, v) => { try { window[s].setItem(k, JSON.stringify(v)); } catch {} };
  const all = () => json('localStorage', POS) || {};
  const get = key => { const r = all()[key]; return r && Date.now() - r.at < TTL ? r : null; };
  function put(key, rec) {
    const m = all();
    if (rec) m[key] = rec; else delete m[key];
    const keys = Object.keys(m);
    if (keys.length > KEEP) keys.sort((a, b) => m[a].at - m[b].at).slice(0, keys.length - KEEP).forEach(k => delete m[k]);
    save('localStorage', POS, m);
  }
  // A blob: URL dies with its page; the host that minted it names the file behind it.
  function keyOf(url) {
    if (!/^blob:/i.test(url)) return url;
    try { return (!top_ && window.parent.dirrmResumeKey && window.parent.dirrmResumeKey(url)) || null; } catch { return null; }
  }

  let T = null, first = true, closed = false;

  // DirHaven's player (ZYZC6R6) keeps its own clock: a converted stream starts at 0 wherever it was asked to
  // begin, and only the player can seek it. Its book, comic and PDF readers remember their own page.
  const eng = () => p._engineOn && window.DirRMEngine;
  const fresh = sel => [...p.mediaContainer.querySelectorAll(sel)].find(n => !T.stale.has(n)) || null;
  function find() {
    let el = p.mediaElement;
    if (!el || !el.isConnected || T.stale.has(el)) el = fresh('video,audio');
    if (el) return { kind: 'media', el };
    if (eng()) return (el = document.querySelector('#dirrm-engine [data-dirrm-text]')) ? { kind: 'text', el } : null;
    if ((el = fresh('.dirrm-embed iframe'))) return { kind: 'embed', el };
    if ((el = fresh('.dirrm-document-viewer iframe'))) return { kind: 'pdf', el };
    if ((el = fresh('.dirrm-text-body'))) return { kind: 'text', el };
    return null;
  }

  /* ── embeds: each site's own message protocol ── */
  function embedAttach(f, pos) {
    let u; try { u = new URL(f.el.src); } catch { return; }
    const kind = /(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname) ? 'yt'
      : u.hostname === 'player.vimeo.com' ? 'vimeo' : u.hostname === 'w.soundcloud.com' ? 'sc' : '';
    const self = T, E = T.emb = { kind, t: null, paused: false, heard: false, vid: null, sought: !pos };
    if (!kind) return;
    if (kind === 'yt') {
      u.searchParams.set('enablejsapi', '1');
      if (pos) {
        if (pos.vid) u.pathname = '/embed/' + pos.vid;
        u.searchParams.set('start', String(Math.floor(pos.t)));
      }
    }
    if (pos && pos.paused) u.searchParams.set(kind === 'sc' ? 'auto_play' : 'autoplay', kind === 'sc' ? 'false' : '0');
    if (u.href !== f.el.src) f.el.src = u.href;
    const origin = u.origin;
    // '*' only until it answers (the frame may still be loading): a subscribe request, no data.
    E.send = m => { try { f.el.contentWindow.postMessage(JSON.stringify(m), E.heard ? origin : '*'); } catch {} };
    window.addEventListener('message', e => {
      if (self !== T || self.emb !== E || e.source !== f.el.contentWindow || e.origin !== origin) return;
      let d = e.data; if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return; } }
      if (!d) return;
      E.heard = true;
      if (kind === 'yt') {
        const i = d.info; if (!i || typeof i !== 'object') return;
        if (typeof i.currentTime === 'number') E.t = i.currentTime;
        if (i.videoData && i.videoData.video_id) E.vid = i.videoData.video_id;
        if (typeof i.playerState === 'number') {
          E.paused = i.playerState === 2; E.ended = i.playerState === 0;
          if (i.playerState === 1) E.sought = true;     // `start` already put it there
        }
      } else if (kind === 'vimeo') {
        if ((d.event === 'ready' || d.event === 'timeupdate') && !E.sought) { E.sought = true; E.send({ method: 'setCurrentTime', value: pos.t }); return; }
        if (d.data && typeof d.data.seconds === 'number') E.t = d.data.seconds;
        if (d.event === 'pause') E.paused = true;
        if (d.event === 'play' || d.event === 'timeupdate') E.paused = false;
        E.ended = d.event === 'ended';
      } else {
        // SoundCloud only accepts a seek once it is really playing.
        if (d.method === 'playProgress') {
          if (!E.sought) { E.sought = true; E.send({ method: 'seekTo', value: pos.t * 1000 }); return; }
          E.t = (d.value && d.value.currentPosition || 0) / 1000; E.paused = false;
        }
        if (d.method === 'pause') E.paused = true;
        E.ended = d.method === 'finish';
      }
    });
  }
  function embedPing(E) {
    if (!E.kind || E.t !== null) return;
    if (E.kind === 'yt') E.send({ event: 'listening', id: 1, channel: 'widget' });
    else for (const v of E.kind === 'vimeo' ? ['timeupdate', 'play', 'pause', 'ended'] : ['playProgress', 'pause', 'finish'])
      E.send({ method: 'addEventListener', value: v });
  }

  /* ── PDF: point the document frame at the reader that knows its page ── */
  let pdfOk = null;
  async function pdfAttach(f, pos) {
    if (p.mediaType !== 'pdf' && T.type !== 'pdf') return;
    if (pdfOk === null) pdfOk = fetch('dirrm-pdf.html').then(r => r.ok).catch(() => false);
    if (!(await pdfOk) || !f.el.isConnected) return;
    const q = new URLSearchParams({ url: new URL(f.el.getAttribute('src'), location.href).href });
    if (p._shouldProxyUpfront && p._shouldProxyUpfront(q.get('url'))) q.set('proxy', p._proxify(q.get('url')));
    if (pos) q.set('pos', JSON.stringify(pos));
    f.el.src = new URL('dirrm-pdf.html?' + q, location.href).href;
  }

  /* ── where are we right now? null = not known yet ── */
  function where(f) {
    if (f.kind === 'media') {
      const el = f.el;
      if (el.readyState < 1) return null;
      if (eng()) {
        const s = eng().store.get();
        return s.durationSec > 0 ? { kind: 'media', t: s.timeSec, paused: T.wantPlay ? false : el.paused, rate: el.playbackRate, ended: el.ended } : null;
      }
      const hls = p._hls, lv = hls && hls.media === el && hls.levels && hls.levels[hls.currentLevel];
      if (!isFinite(el.duration) || (lv && lv.details && lv.details.live)) return null;
      return { kind: 'media', t: el.currentTime, paused: T.wantPlay ? false : el.paused, rate: el.playbackRate, ended: el.ended };
    }
    if (f.kind === 'embed') return T.emb && T.emb.t !== null
      ? { kind: 'embed', t: T.emb.t, paused: T.emb.paused, vid: T.emb.vid || undefined, ended: T.emb.ended } : null;
    if (f.kind === 'pdf') { try { const x = f.el.contentWindow.__dirrmPos(); return x ? { kind: 'pdf', ...x } : null; } catch { return null; } }
    return { kind: 'text', top: f.el.scrollTop, h: f.el.scrollHeight };
  }

  /* ── put us back. true = there; sampling may begin ── */
  function apply(f, pos) {
    const late = Date.now() - T.t0 > GIVE_UP_MS;
    if (f.kind !== pos.kind) return false;            // error card: keep the record for the next try
    if (f.kind === 'media') return applyMedia(f.el, pos, late);
    if (f.kind === 'embed') return !!T.emb && (!T.emb.kind || (T.emb.sought && T.emb.t !== null && Math.abs(T.emb.t - pos.t) < 5) || (late && T.emb.sought));
    if (f.kind === 'pdf') return !!where(f);
    // Same width = same height = the exact pixel; a different width lands proportionally.
    const h = f.el.scrollHeight;
    f.el.scrollTop = Math.abs(h - pos.h) < 3 ? pos.top : pos.top * h / (pos.h || h);
    T.textUntil = T.textUntil || Date.now() + 1500;   // highlighting can reflow it once more
    if (!T.textWatch) {
      T.textWatch = true;
      const self = T;
      for (const ev of ['wheel', 'pointerdown', 'touchstart', 'keydown']) addEventListener(ev, () => { self.textUntil = 1; }, { once: true, capture: true });
    }
    return Date.now() > T.textUntil;
  }
  function applyMedia(el, pos, late) {
    if (!T.m) {
      const self = T, m = T.m = {};
      if (pos.paused) {
        // The player autoplays and answers an early pause by starting again, so start
        // silently and keep stopping it until the person presses something.
        el.volume = 0;
        m.hold = () => { if (!m.free && !self.settled && !el.paused) { el.pause(); m.held = Date.now(); } };
        el.addEventListener('playing', m.hold);
        for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { m.free = true; }, { once: true, capture: true });
      } else T.wantPlay = true;
    }
    if (el.readyState < 1) return false;
    if (!T.m.sought) {
      if (eng() && eng().store.get().resolved && eng().store.get().resolved.transcodeStartSec !== undefined) {
        T.m.sought = Date.now(); eng().seekTo(pos.t); return false;
      }
      const s = el.seekable, end = s.length ? s.end(s.length - 1) : 0;
      if (end < pos.t - 1 && !late) return false;     // not reachable yet (buffering, no ranges)
      el.currentTime = Math.min(pos.t, Math.max(0, el.duration - 0.05));
      if (pos.rate) el.playbackRate = pos.rate;
      T.m.sought = Date.now();
    }
    const since = Date.now() - T.m.sought;
    if (pos.paused) {
      if (el.readyState >= 3) T.m.hold();
      if (!T.m.free && (!el.paused || Date.now() - (T.m.held || T.m.sought + 2000) < 1000)) return false;
      if (!T.m.free && !eng()) el.currentTime = Math.min(pos.t, Math.max(0, el.duration - 0.05));
      el.muted = !!p.isMuted; el.volume = p.volume;
      return true;
    }
    if (since < 1500) return false;                   // the player un-mutes at 400ms; a refusal shows after that
    if (el.paused) offerTap(el); else T.wantPlay = false;
    return true;
  }
  /* The browser refused sound without a tap: sit at the right second and offer one. */
  function offerTap(el) {
    const self = T;
    el.addEventListener('playing', () => {
      self.wantPlay = false;
      const ov = p.mediaContainer.querySelector('.dirrm-tap-play'); if (ov) ov.remove();
    }, { once: true });
    if (p._showTapToPlay) p._showTapToPlay(() => { el.muted = !!p.isMuted; return el.play().catch(() => {}); });
  }

  function start(url) {
    const key = keyOf(url);
    // Only the first item of a fresh page resumes; the player's own next/queue starts at 0.
    const rec = first && key ? get(key) : null;
    // A pause is restored after a refresh; opening it again later just plays.
    if (rec && rec.pos && !reloaded) rec.pos.paused = false;
    const h = (p._history || [])[p._histIndex] || {};
    const stale = T ? [...p.mediaContainer.querySelectorAll('*')] : [];
    T = { url, key, type: h.url === url ? (h.type || '') : '', title: p._lastTitle || '',
          pos: rec && rec.pos, vol: rec && rec.vol, settled: !(rec && rec.pos), stale: new Set(stale), t0: Date.now() };
    first = false;
    if (top_) { if (!/^blob:/i.test(url)) save('sessionStorage', TAB, { url, title: T.title, type: T.type }); }
    else { try { window.parent.dirrmResumeNow && window.parent.dirrmResumeNow(url, T.title, T.type); } catch {} }
  }

  function sample(force) {
    if (closed) return;
    const url = p._lastUrl;
    if (url && (!T || T.url !== url)) start(url);
    if (!T) return;
    const f = find();
    if (!f) return;
    if (T.el !== f.el) {
      T.el = f.el; T.emb = null; T.m = null;
      const pos = !T.settled && T.pos.kind === f.kind ? T.pos : null;
      if (typeof T.vol === 'number') {
        p.volume = T.vol; if (p.volumeFill) p.volumeFill.style.width = (T.vol * 100) + '%';
        if (f.kind === 'media') f.el.volume = T.vol;
        if (eng()) eng().store.set({ volume: T.vol });
      }
      if (f.kind === 'embed') embedAttach(f, pos);
      if (f.kind === 'pdf') pdfAttach(f, pos);
    }
    if (T.emb) embedPing(T.emb);
    if (!T.settled) {
      if (!apply(f, T.pos)) return;
      T.settled = true;                               // never overwrite a saved spot with 0:00 before this
    }
    if (!T.key) return;
    const pos = where(f);
    if (!pos) return;
    if (pos.ended) { if (!T.gone) { T.gone = true; put(T.key, null); } return; }
    T.gone = false;
    if (!force && Date.now() - (T.wrote || 0) < 1000) return;
    T.wrote = Date.now(); put(T.key, { pos, vol: p.volume, at: Date.now() });
  }
  const tick = force => { try { sample(force); } catch (e) { console.warn('[dirrm] position not saved:', e); } };

  const close = p.close.bind(p);
  p.close = function () {
    closed = true;
    if (T && T.key) put(T.key, null);
    try { sessionStorage.removeItem(TAB); } catch {}
    close();
  };
  const load = p.loadMedia.bind(p);
  p.loadMedia = function (...a) { closed = false; return load(...a); };

  // Refresh of the standalone player: come back to what was on, even if it moved past ?url=.
  if (top_ && reloaded) {
    const tab = json('sessionStorage', TAB);
    if (tab && tab.url && tab.url !== p._lastUrl) p.loadMedia(tab.url, tab.title, tab.type || null);
  }
  tick();
  setInterval(tick, 200);
  addEventListener('pagehide', () => tick(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) tick(true); });
})();
