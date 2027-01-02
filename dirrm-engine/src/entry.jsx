// DirHaven's DirRM player, standing on its own. The player itself (modes, viewers, visualizers,
// queue, subtitles) is DirHaven's source, built by ../build.mjs; this file is only what DirHaven's
// app does around it, for dirrm-player.html.
import { API } from './net.js';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@dh/player/ui/tokens/styles.css';
import './standalone.css';
import { PlayerStore } from '@dh/player/core/store';
import { PlayerController } from '@dh/player/core/controller';
import { MainPlayerV3 } from '@dh/player/ui/components/modes/MainPlayerV3';
import { MiniPlayerV3 } from '@dh/player/ui/components/modes/MiniPlayerV3';
import { PiPPlayerV3 } from '@dh/player/ui/components/modes/PiPPlayerV3';
import { kindFromItem, kindForExt } from '@dh/player/core/mediaKind.js';
import { installMediaReaper } from '@dh/player/mediaReaper.js';
import { StandaloneBridge } from './bridge.js';

installMediaReaper();
const store = new PlayerStore();
const controller = new PlayerController(StandaloneBridge, store);
const listeners = new Set();
const emit = (type, data) => { for (const l of listeners) { try { l(type, data); } catch (e) { console.error('[dirrm]', e); } } };

const FAV = 'dirrm:favorites';
const favs = () => { try { return JSON.parse(localStorage.getItem(FAV)) || []; } catch { return []; } };
const shareable = (url) => /^https?:/i.test(url);

let say = () => {};
function onAction(a) {
  const item = store.get().item;
  if (!item) return;
  const url = a.payload?.url || item.url;
  switch (a.type) {
    case 'NEXT': if (controller.hasQueuedNext()) controller.playNext(); else emit('next'); break;
    case 'PREV': if (store.get().queueIndex > 0) controller.playPrev(); else emit('prev'); break;
    case 'TOGGLE_FAVORITE': {
      const list = favs(), on = list.some((f) => f.url === item.url);
      if (!shareable(item.url)) { say('A file from your device cannot be saved as a favorite.'); break; }
      try { localStorage.setItem(FAV, JSON.stringify(on ? list.filter((f) => f.url !== item.url) : [{ url: item.url, title: item.title, type: item.type }, ...list].slice(0, 500))); } catch { /* storage blocked */ }
      say(on ? 'Removed from favorites on this device.' : 'Saved to favorites on this device.');
      break;
    }
    case 'SHARE': {
      if (!shareable(item.url)) { say('This file is only on your device, so it has no link.'); break; }
      const link = 'https://vintinuum.com/dirrm-player.html?' + new URLSearchParams({ url: item.url, title: item.title, type: item.type });
      navigator.clipboard.writeText(link).then(() => say('Link copied.'), () => say('The browser refused to copy the link.'));
      break;
    }
    case 'DOWNLOAD': { const l = document.createElement('a'); l.href = item.url; l.download = item.title || 'media'; l.target = '_blank'; l.rel = 'noopener'; l.click(); break; }
    case 'OPEN_EXTERNAL': case 'BROWSE_DIRECTORY': if (/^(https?|blob):/i.test(url)) window.open(url, '_blank', 'noopener'); break;
    case 'MINIMIZE': controller.setMode('mini'); break;
    case 'PIP': controller.setMode('pip'); break;
    case 'THEATER': controller.setMode(store.get().mode === 'theater' ? 'main' : 'theater'); break;
    case 'CLOSE': emit('close'); break;
    case 'PLAY_PAUSE': case 'CHANGE_QUALITY': case 'SEEK_RELATIVE': break; // the player does these itself
    default: controller.dispatch(a);
  }
}

function App() {
  const [s, setS] = useState(store.get());
  const [note, setNote] = useState('');
  useEffect(() => { setS(store.get()); return store.subscribe(setS); }, []);
  useEffect(() => {
    let t; say = (m) => { setNote(m); clearTimeout(t); t = setTimeout(() => setNote(''), 3500); };
    return () => clearTimeout(t);
  }, []);
  if (!s.item) return null;
  const props = { controller, item: s.item, onAction };
  const notice = note ? <div className="dirrm-standalone-note" role="status">{note}</div> : null;
  if (s.mode === 'pip') return <PiPPlayerV3 {...props} onExpand={() => controller.setMode('main')} />;
  if (s.mode === 'mini') return <MiniPlayerV3 {...props} notice={notice} />;
  return <>
    <MainPlayerV3 {...props} notice={notice} isFavorited={favs().some((f) => f.url === s.item.url)} />
  </>;
}

const host = document.createElement('div');
host.id = 'dirrm-engine';
document.body.appendChild(host);
createRoot(host).render(<App />);

// A window of our own: the floating panel fills it, as a column that gives the media the slack.
new MutationObserver(() => {
  const el = host.querySelector('.dirrm-player-root[data-mode="main"]');
  if (el && !el.hasAttribute('data-dirrm-sized')) el.setAttribute('data-dirrm-sized', '1');
}).observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-mode', 'data-dirrm-sized'] });

const TYPES = { stream: 'video', docs: null, document: null, unknown: null, auto: null };
function toItem({ url, title, type, thumbUrl }) {
  const named = kindFromItem({ url: /^(blob|data):/i.test(url) ? '' : url, title }, location.origin);
  const hinted = type in TYPES ? TYPES[type] : type;
  let directoryUrl;
  try { const u = new URL(url); if (/^https?:$/.test(u.protocol)) directoryUrl = new URL('.', u).href; } catch { /* local */ }
  return { id: url, url, title: title || 'Untitled', type: named || hinted || 'file', directoryUrl, thumbUrl };
}

// The browser refused sound before any tap: start silent, and give the sound back at the first touch.
let opened = 0;
const started = new WeakSet();
document.addEventListener('playing', (e) => started.add(e.target), true);
function startAnyway() {
  const el = media();
  if (!el || !el.paused || started.has(el) || store.get().muted || navigator.userActivation?.hasBeenActive) return;
  store.set({ muted: true, playback: 'playing' });
  const back = () => { for (const e of ['pointerdown', 'keydown']) removeEventListener(e, back, true); store.set({ muted: false }); };
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, back, true);
}

const media = () => document.querySelector('#dirrm-engine video, #dirrm-engine audio, [data-dirrm-parking] video, [data-dirrm-parking] audio');

// A file the browser turns out not to decode moves to the converter by itself, and a converted
// stream only knows as much length as has arrived: ask for the file's own.
const lengths = new Map();
document.addEventListener('loadstart', (e) => {
  const url = store.get().item?.url, src = e.target.currentSrc || '';
  if (!url || !src.startsWith(API) || !/[?&]fixed=1/.test(src) || lengths.has(url)) return;
  lengths.set(url, 0);
  fetch('/api/dirrm/probe?' + new URLSearchParams({ url })).then((r) => r.json()).then((p) => {
    if (p.duration > 0) { lengths.set(url, p.duration); if (store.get().item?.url === url) store.set({ durationSec: p.duration }); }
  }).catch(() => lengths.delete(url));
}, true);

let last = store.get();
store.subscribe((s) => {
  const whole = s.item && lengths.get(s.item.url);
  if (whole && s.durationSec !== whole) { store.set({ durationSec: whole }); return; }
  const p = last; last = s;
  if (s.mode !== p.mode) emit('mode', s.mode);
  if (s.volume !== p.volume || s.muted !== p.muted) emit('volume', { volume: s.volume, muted: s.muted });
  if (s.playback !== p.playback) {
    if (s.playback === 'paused' && Date.now() - opened < 15000) setTimeout(startAnyway, 0);
    if (s.playback === 'ended') setTimeout(() => {
      if (store.get().playback !== 'ended') return;
      if (controller.hasQueuedNext()) controller.playNext(); else emit('ended');
    }, 0);
  }
  if (s.item !== p.item || s.resolved !== p.resolved) setTimeout(() => emit('media', { item: store.get().item, el: media() }), 60);
});

window.DirRMEngine = {
  build: __DIRRM_BUILD__, store, controller, media,
  on(l) { listeners.add(l); return () => listeners.delete(l); },
  kindOf: (url, title) => kindFromItem({ url: /^(blob|data):/i.test(url) ? '' : url, title }, location.origin),
  kindForExt,
  open(o) { opened = Date.now(); return controller.open(toItem(o), { mode: o.mode, startTimeSec: o.startTimeSec }); },
  enqueue(o) { controller.addToQueue(toItem(o)); },
  /** Stops, and hands back what was still waiting to play. */
  close() {
    const s = store.get(), waiting = s.queue.slice(s.queueIndex + 1);
    controller.dispatch({ type: 'CLOSE' });
    store.set({ queue: [], queueIndex: -1 });
    return waiting;
  },
  setMode: (m) => controller.setMode(m),
  play: () => store.set({ playback: 'playing' }),
  pause: () => store.set({ playback: 'paused' }),
  seekTo: (t) => store.set({ timeSec: Math.max(0, t) }),
};
