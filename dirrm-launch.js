/* ════════════════════════════════════════════════════════════════════════════
   DIRRM-LAUNCH — Universal DirRM Player invocation library

   Lord Vinta directive (2026-06-05): "i want the exact version and visualizers
   used in all three sizes of dirrm player used throughout entire brain and
   extension everywhere in mobile app pulse etc anything that can or will or
   does play media goes through dirrm i want it to become the go to most
   optimized successfull profitabl addicting eye catchy media player of all
   time and it will as it stands currently in dirhaven app so i want it
   exactly asw it currently is most updated in dirhaven app all across and
   everywhere media is played in vintinuum across all its mediums extensions
   and all"

   Canonical player:
       /home/vinta/vintinuum/dirrm-player.html        (source of truth)
       https://vintinuum.com/dirrm-player.html  (live)

   This library is the SINGLE FUNCTION every surface in Vintinuum should
   call to play any media. It abstracts:
     • popup window (extension contexts where we can't iframe)
     • in-page iframe + postMessage (brain.html, jarvis.html, mobile, etc.)
     • new browser tab (full-tab playback)
     • mode selection (main / mini / pip / theater)
     • autoplay flag
     • event listening (modeChanged, playerClosed, mediaEnded)

   Supported media types (auto-detected by the canonical player):
     • video    — mp4, webm, mkv, mov, avi, m4v, mpg, mpeg, ts, vob, 3gp, flv, wmv
     • audio    — mp3, wav, flac, m4a, ogg, opus, aac, aiff, wma, alac
     • image    — jpg, jpeg, png, gif, webp, bmp, tiff, svg, heic
     • pdf      — pdf
     • ebook    — epub, mobi, azw, azw3, djvu
     • stream   — m3u8 (HLS), mpd (DASH), .ism
     • 3d-model — glb, gltf, fbx, obj, stl
     • document — doc, docx, xls, xlsx, ppt, pptx, txt, md, rtf
     • iframe   — youtube, vimeo, soundcloud, spotify, twitch, anything with an embed URL
     • text     — plain text rendering with monospace + syntax detection
   Any URL DirHaven's open-directory crawler can encounter, the player plays.

   Usage:

     // 1) Simplest: pop the player in a new window (extension popup, link click)
     await dirrmLaunch.open({ url: 'http://example.com/file.mp4' });

     // 2) Embed inside the current page (brain, jarvis, future surfaces)
     const handle = await dirrmLaunch.open({
       url: 'http://example.com/file.mp3',
       title: 'My Track',
       embedIn: document.getElementById('player-slot'),
       mode: 'mini',
     });
     // ...later:
     handle.setMode('theater');
     handle.load({ url: nextUrl, title: nextTitle });
     handle.close();
     handle.on('modeChanged', m => console.log('mode is now', m));
     handle.on('playerClosed', () => console.log('user closed it'));

     // 3) Force a new tab
     await dirrmLaunch.open({ url, embedIn: 'newtab' });

   The library auto-detects its runtime:
     • Browser page with DOM → can iframe or window.open
     • Extension service worker → must use chrome.windows.create (no DOM)
     • Extension content script → can iframe into page
     • Mobile webview → iframe overlay
   ════════════════════════════════════════════════════════════════════════════ */

(function (root, factory) {
  // UMD: works as <script>, CommonJS, ES module, and Chrome extension contexts
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.dirrmLaunch = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ── CONFIG ────────────────────────────────────────────────────────────────
  // The apex, NOT the github.io project path. The repo's Pages CNAME is
  // vintinuum.com, so Pages 301s vintaclectic.github.io/vintinuum/* to the apex.
  // Naming the apex directly avoids a redirect hop on every cross-origin launch —
  // hops are where a long ?url= payload is most likely to be mangled or dropped.
  const CANONICAL_URL = 'https://vintinuum.com/dirrm-player.html';
  const RELATIVE_URL  = 'dirrm-player.html';   // when invoked from a vintinuum page
  const VALID_MODES   = ['main', 'mini', 'pip', 'theater'];
  const activePlayers = new WeakMap();

  // ── DETECT RUNTIME ────────────────────────────────────────────────────────
  function isExtensionContext() {
    return typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id;
  }
  function isServiceWorker() {
    return typeof self !== 'undefined' && typeof importScripts === 'function'
        && typeof window === 'undefined';
  }
  function hasDOM() {
    return typeof document !== 'undefined' && document.body !== undefined;
  }
  // Is the canonical player available at OUR OWN origin? If so we must use the
  // relative path, because a cross-origin player cannot reach the media we are
  // handing it, cannot be postMessaged without an origin pin, and — the failure
  // that exposed this — is simply unreachable when the page is offline or
  // self-hosted.
  //
  // THE BUG THIS FIXES (2026-08-08, organ 6). The test was a hostname substring
  // allowlist: `vintaclectic` OR `localhost`. That is wrong in the one direction
  // that fails silently. A world served from 127.0.0.1, a LAN address, a `.local`
  // name, a Codespace, a preview deploy, or ANY federated self-hosted world node
  // — every one of which ships dirrm-player.html right next to the page that is
  // asking — fell through to the GitHub Pages CANONICAL_URL. Measured: the world
  // at http://127.0.0.1:41529 opened
  // `https://vintaclectic.github.io/.../dirrm-player.html?url=http://127.0.0.1:...`,
  // which resolved to chrome-error://chromewebdata, played nothing, and reported
  // nothing — an iframe cannot tell its parent it failed to load, so the player
  // appeared to open and simply never made a sound. DIRVERSE's whole federation
  // story is self-hosted world nodes, so this was going to be broken for every
  // one of them.
  //
  // The honest test is not "what is this hostname called" but "IS THE PLAYER
  // HERE?", and we can answer that exactly rather than guessing: this very
  // library was loaded from somewhere, and dirrm-player.html is its sibling in
  // every deployment. `document.currentScript` (captured at parse time, before
  // any async work can null it) gives us that path directly.
  //
  // This also fixes the OTHER direction the substring test got wrong: an
  // extension CONTENT SCRIPT injected into a third-party page has
  // `location.host` of that page, so a naive "any http(s) page is ours" rule
  // would emit a relative URL resolving against youtube.com. Deriving from the
  // script's own URL cannot make that mistake — a content script's src is a
  // chrome-extension:// URL, which is not same-origin with the page, so we
  // correctly fall through to the canonical player.
  //
  // Falls back to the old allowlist only when currentScript is unavailable
  // (an inline eval, a bundler that inlined us), so no existing caller regresses.
  const _selfSrc = (function () {
    try {
      if (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) {
        return document.currentScript.src;
      }
    } catch (_) {}
    return null;
  })();

  function siblingPlayerUrl() {
    if (!hasDOM()) return null;
    try {
      if (!_selfSrc) return null;
      const me = new URL(_selfSrc, location.href);
      if (me.origin !== location.origin) return null;   // injected from elsewhere
      return new URL(RELATIVE_URL, me).href;            // the sibling, absolute+exact
    } catch (_) { return null; }
  }

  function isSameOriginVintinuum() {
    if (!hasDOM()) return false;
    if (siblingPlayerUrl()) return true;
    try {
      // legacy fallback for callers where currentScript is not observable
      return location.host.includes('vintaclectic') || location.host.includes('localhost');
    } catch { return false; }
  }

  // ── URL BUILDER ───────────────────────────────────────────────────────────
  function buildPlayerUrl({ url, title, type, mode, autoplay } = {}) {
    // Prefer the player that sits NEXT TO THIS LIBRARY (exact, origin-checked),
    // then the relative path, and only then the canonical GitHub Pages URL. See
    // isSameOriginVintinuum() above for why a hostname substring test was wrong.
    const base = siblingPlayerUrl()
      || (isSameOriginVintinuum() ? RELATIVE_URL : CANONICAL_URL);
    const qs = new URLSearchParams();
    if (url) qs.set('url', url);
    if (title) qs.set('title', title);
    if (type) qs.set('type', type);
    if (mode && VALID_MODES.includes(mode)) qs.set('mode', mode);
    if (autoplay) qs.set('autoplay', '1');
    return base + (qs.toString() ? '?' + qs.toString() : '');
  }

  // ── EXTRACT A PLAYABLE URL OUT OF PASTED TEXT ────────────────────────────
  // Open-directory URLs are the hostile case, and they are the whole point of
  // DirRM. A real one looks like:
  //   https://host/movies/Disclosure Day (2026) [1080p] [YTS.GG - YTS.BZ]/
  //     Disclosure.Day.2026.1080p.WEBRip.x264.AAC5.1-[YTS.GG - YTS.BZ].mp4
  // which carries SPACES, PARENTHESES and SQUARE BRACKETS in the path. Two
  // traps we must not fall into:
  //   1. Stopping the match at the first whitespace truncates the filename
  //      mid-word (that is how ".../AAC5.1-[" happens — a dead link).
  //   2. Blindly stripping trailing ),.;!? eats punctuation that is genuinely
  //      part of the filename (".../Movie (2026).mp4").
  // So: take everything from the scheme onward, then trim only trailing
  // characters that cannot plausibly end a URL — and never trim when the
  // string already ends in a file extension.
  const TRAILING_NOISE = /[\s"'<>»”’]+$/;
  function trimUrlNoise(u) {
    let out = String(u).replace(TRAILING_NOISE, '');
    // Sentence punctuation is only noise when it does NOT terminate a real
    // filename. ".../Movie (2026).mp4" keeps its ')' and '.'; "see .../a.mp4."
    // loses the stray period.
    if (!/\.[A-Za-z0-9]{2,5}$/.test(out)) {
      out = out.replace(/[),.;!?]+$/g, '');
    }
    // Balance brackets: a trailing '[' or unmatched '(' is never part of a
    // usable URL, it is a paste that got cut short.
    while (/[[(]$/.test(out)) out = out.slice(0, -1);
    return out;
  }
  function extractPlayableUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    // A local file's blob: URL has http:// inside it. Cutting that out turned every
    // dropped file into a dead link on the origin (task 22J47RT).
    if (/^(blob|data):/i.test(s)) return s;
    // Scheme lane: keep spaces/brackets that belong to the path. We take the
    // remainder of the line rather than \S+ so open-dir names survive intact.
    const absolute = s.match(/https?:\/\/[^\n\r]+/i);
    if (absolute) return trimUrlNoise(absolute[0]);
    const host = s.match(/(?:^|\s)((?:[\w-]+\.)+[a-z]{2,}(?:[/:][^\n\r]*)?)/i);
    if (host) return trimUrlNoise(host[1]);
    return s;
  }

  // ── ENCODE THE PATH SO THE BROWSER KEEPS THE WHOLE FILENAME ──────────────
  // Spaces and []{}^ etc. are not legal in a URL path. Left raw, they get
  // mangled or truncated on the way to <video src>. We percent-encode ONLY
  // the offenders, and only where they are not already encoded, so an
  // already-correct %20/%5B URL passes through byte-identical.
  function normalizePlayableUrl(u) {
    const s = String(u || '');
    if (!s || /^(data|blob):/i.test(s)) return s;
    const m = s.match(/^([a-z][a-z0-9+.-]*:\/\/[^/?#]*)([^?#]*)(.*)$/i);
    if (!m) return s;
    const [, origin, path, tail] = m;
    const encoded = path.replace(/%(?![0-9a-f]{2})|[^A-Za-z0-9%\-._~!$&'()*+,;=:@/]/gi, (ch) =>
      Array.from(ch)
        .map((c) => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'))
        .join('')
    );
    return origin + encoded + tail;
  }

  // ── FILE EXTENSION FROM THE LAST PATH SEGMENT ONLY ───────────────────────
  // Splitting the whole URL on '.' is the bug that made a scene-release name
  // ("...x264.AAC5.1-[YTS.GG - YTS.BZ].mp4") report an extension of "1-[".
  // The extension lives in the final segment, after its final dot, and nowhere
  // else — the host's dots and the release tag's dots are not extensions.
  function extFromUrl(url) {
    let path = String(url || '');
    try { path = new URL(url).pathname; }
    catch { path = path.split('?')[0].split('#')[0]; }
    let seg = path.split('/').filter(Boolean).pop() || '';
    try { seg = decodeURIComponent(seg); } catch {}
    const dot = seg.lastIndexOf('.');
    if (dot < 0 || dot === seg.length - 1) return '';
    const ext = seg.slice(dot + 1).toLowerCase();
    // A real extension is short and alphanumeric. "1-[" and "GG%20-%20YTS" are not.
    return /^[a-z0-9]{1,5}$/.test(ext) ? ext : '';
  }

  // ── DETECT MEDIA TYPE FROM URL (mirrors player's own detection) ──────────
  // Used by callers that want to log the type, or pass it explicitly. The
  // player auto-detects too — this is just a hint.
  const EXT_TO_TYPE = {
    mp4:'video', webm:'video', mkv:'video', mov:'video', avi:'video',
    m4v:'video', mpg:'video', mpeg:'video', ts:'video', vob:'video',
    '3gp':'video', flv:'video', wmv:'video', ogv:'video',
    mp3:'audio', wav:'audio', flac:'audio', m4a:'audio', ogg:'audio',
    opus:'audio', aac:'audio', aiff:'audio', wma:'audio', alac:'audio', mid:'audio', midi:'audio',
    jpg:'image', jpeg:'image', png:'image', gif:'image', webp:'image',
    bmp:'image', tiff:'image', tif:'image', svg:'image', heic:'image',
    pdf:'pdf',
    epub:'ebook', mobi:'ebook', azw:'ebook', azw3:'ebook', djvu:'ebook',
    m3u8:'stream', mpd:'stream', ism:'stream',
    glb:'model', gltf:'model', fbx:'model', obj:'model', stl:'model',
    doc:'docs', docx:'docs', xls:'docs', xlsx:'docs', ppt:'docs', pptx:'docs',
    txt:'docs', md:'docs', rtf:'docs', csv:'docs',
    zip:'archive', rar:'archive', '7z':'archive', tar:'archive', gz:'archive', iso:'archive',
  };
  function detectType(url) {
    url = extractPlayableUrl(url);
    if (!url) return 'video';
    if (url.startsWith('data:')) {
      const m = url.match(/^data:([a-z]+)\//i);
      if (m) {
        const t = m[1].toLowerCase();
        if (t === 'image') return 'image';
        if (t === 'audio') return 'audio';
        if (t === 'video') return 'video';
      }
      return 'video';
    }
    if (url.startsWith('blob:')) return 'video';
    if (/youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com|soundcloud\.com|spotify\.com|bandcamp\.com|tiktok\.com|rumble\.com|kick\.com|twitch\.tv/i.test(url)) {
      return /soundcloud|spotify|bandcamp/i.test(url) ? 'audio' : 'video';
    }
    const ext = extFromUrl(url);
    if (ext && EXT_TO_TYPE[ext]) return EXT_TO_TYPE[ext];
    return 'video';
  }

  // ── HANDLE — what the caller gets back ────────────────────────────────────
  // Wraps either an iframe or a popup window with a uniform API.
  function createHandle({ surface, iframe, popupWin, popupId, target }) {
    const listeners = new Map(); // event → [callback]
    let closed = false;

    function emit(event, payload) {
      const list = listeners.get(event) || [];
      for (const cb of list) {
        try { cb(payload); } catch (e) { console.warn('[dirrm-launch] listener error:', e); }
      }
    }

    function postToPlayer(msg) {
      if (closed) return false;
      if (surface === 'iframe' && iframe && iframe.contentWindow) {
        try { iframe.contentWindow.postMessage(msg, '*'); return true; }
        catch (e) { console.warn('[dirrm-launch] iframe postMessage failed:', e); return false; }
      }
      if (surface === 'popup' && popupWin && !popupWin.closed) {
        try { popupWin.postMessage(msg, '*'); return true; }
        catch (e) { console.warn('[dirrm-launch] popup postMessage failed:', e); return false; }
      }
      return false;
    }

    function setupMessageBridge() {
      if (!hasDOM() || closed) return;
      const onMsg = (event) => {
        // Filter: only accept messages that look like they came from a dirrm player.
        const data = event.data || {};
        if (!data || typeof data !== 'object' || !data.action) return;
        if (surface === 'iframe' && iframe && event.source !== iframe.contentWindow) return;
        // Inbound events from player: modeChanged, playerClosed, mediaEnded, ready
        if (data.action === 'modeChanged') emit('modeChanged', data.mode);
        else if (data.action === 'playerClosed') {
          closed = true; emit('playerClosed');
          (listeners.get('__cleanup') || []).forEach((fn) => fn());
        }
        else if (data.action === 'mediaEnded') emit('mediaEnded', data);
        else if (data.action === 'queued') emit('queued', data);
        else if (data.action === 'ready') emit('ready', data);
        else if (data.action === 'playStarted') emit('playStarted', data);
        else if (data.action === 'progress') emit('progress', data);
      };
      window.addEventListener('message', onMsg);
      listeners.set('__cleanup', [() => window.removeEventListener('message', onMsg)]);
    }
    setupMessageBridge();

    return {
      surface, iframe, popupWin, target,
      load(opts) { return postToPlayer({ action: 'load', ...opts }); },
      enqueue(opts) { return postToPlayer({ action: 'enqueue', ...opts }); },
      setMode(mode) {
        if (!VALID_MODES.includes(mode)) {
          console.warn('[dirrm-launch] invalid mode:', mode);
          return false;
        }
        return postToPlayer({ action: 'setMode', mode });
      },
      play()  { return postToPlayer({ action: 'play' }); },
      pause() { return postToPlayer({ action: 'pause' }); },
      stop()  { return postToPlayer({ action: 'stop' }); },
      /**
       * Attach or replace the local self-view PIP in a live session.
       * For non-live sessions this is a no-op — the handle signature is uniform.
       * Uses the same registry+postMessage path as the initial stream handoff.
       */
      setLocalStream(ls) {
        if (!ls || typeof window === 'undefined') return;
        if (!window.__DIRRM_LIVE_STREAMS) window.__DIRRM_LIVE_STREAMS = {};
        const lk = 'ls_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
        window.__DIRRM_LIVE_STREAMS[lk] = ls;
        return postToPlayer({ action: 'setLocalStream', localStreamKey: lk });
      },
      close() {
        closed = true;
        if (surface === 'iframe' && iframe && iframe.parentNode) {
          try { iframe.parentNode.removeChild(iframe); } catch {}
        }
        if (surface === 'popup' && popupWin && !popupWin.closed) {
          try { popupWin.close(); } catch {}
        }
        (listeners.get('__cleanup') || []).forEach(fn => fn());
        emit('playerClosed');
      },
      on(event, callback) {
        if (!listeners.has(event)) listeners.set(event, []);
        listeners.get(event).push(callback);
        return () => {
          const arr = listeners.get(event) || [];
          const idx = arr.indexOf(callback);
          if (idx >= 0) arr.splice(idx, 1);
        };
      },
      isClosed: () => closed,
    };
  }

  // ── LIVE STREAM REGISTRY (same-page MediaStream handoff) ─────────────────
  // MediaStream objects cannot be serialised through JSON (postMessage), so we
  // keep a window-scoped registry keyed by a random ID. dirrm-launch writes the
  // stream here, sends the key over postMessage, and the embedded player iframe
  // reads it synchronously — both windows are the SAME document origin, so the
  // shared window object is accessible without any cross-origin restriction.
  //
  // Entries are deleted by the player immediately after consumption so the ref
  // doesn't leak (the underlying MediaStream is still referenced by the player's
  // video.srcObject). The registry is initialised lazily here.
  function _liveStreamKey(stream) {
    if (!hasDOM()) return null;
    if (!window.__DIRRM_LIVE_STREAMS) window.__DIRRM_LIVE_STREAMS = {};
    const key = 'ls_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
    window.__DIRRM_LIVE_STREAMS[key] = stream;
    return key;
  }

  // ── OPEN — the one function callers use ───────────────────────────────────
  async function open(opts = {}) {
    const {
      url,
      title = '',
      type = null,           // auto-detect if null
      mode = 'main',
      autoplay = true,
      embedIn = null,        // DOM element | 'newtab' | 'popup' | null (default: popup if no DOM, iframe in body if DOM)
      popupWidth = 900,
      popupHeight = 560,
      // Live WebRTC options — only used when type:'live'
      stream = null,         // RTCPeerConnection remote MediaStream
      localStream = null,    // local getUserMedia stream for self-view PIP (optional)
    } = opts;

    const playableUrl = normalizePlayableUrl(extractPlayableUrl(url));
    const finalType = type || detectType(playableUrl);
    const playerUrl = buildPlayerUrl({ url: playableUrl, title, type: finalType, mode, autoplay });

    // ── Decision tree for HOW to surface the player ────────────────────────
    // LIVE streams with a MediaStream object MUST use a same-page embed — postMessage
    // cannot transfer a MediaStream across a cross-origin (or even same-origin) iframe
    // boundary. The stream is passed via the window.__DIRRM_LIVE_STREAMS registry in
    // the same document so the player iframe can read it as a live JS object reference.
    const isLiveStream = finalType === 'live' && stream instanceof (
      (typeof MediaStream !== 'undefined') ? MediaStream : Object
    );

    let surface;
    if (isLiveStream && hasDOM()) {
      // Force same-page iframe — this is the only path that can hand over a MediaStream.
      surface = 'iframe-live';
    } else if (embedIn === 'newtab') {
      surface = 'newtab';
    } else if (embedIn === 'popup') {
      surface = 'popup';
    } else if (embedIn && typeof embedIn === 'object' && embedIn.appendChild) {
      surface = 'iframe';
    } else if (isExtensionContext() && (isServiceWorker() || !hasDOM())) {
      // Extension service worker / background — only popup is possible
      surface = 'popup';
    } else if (hasDOM()) {
      // Default in-page: floating iframe at standard position
      surface = 'iframe';
    } else {
      surface = 'popup';
    }

    // Reuse one in-page player per target. New media joins the queue rather
    // than interrupting what is currently playing or being viewed.
    if (hasDOM() && (surface === 'iframe' || surface === 'iframe-live')) {
      const queueTarget = (embedIn && typeof embedIn === 'object' && embedIn.appendChild)
        ? embedIn : document.body;
      const current = activePlayers.get(queueTarget);
      if (current && !current.isClosed()) {
        current.enqueue({ url, title, type: finalType });
        return current;
      }
    }

    // ── Execute the surface choice ─────────────────────────────────────────
    if (surface === 'iframe-live') {
      // Same-page live embed.
      // 1. Embed the player as an iframe (same origin as the caller — GitHub Pages or localhost).
      // 2. Register the MediaStream in window.__DIRRM_LIVE_STREAMS so the iframe can
      //    pick it up via the shared window object.
      // 3. Send a 'loadLive' postMessage with the registry key — not the stream itself.
      // 4. The player reads the stream by key and deletes the registry entry immediately.
      const streamKey    = _liveStreamKey(stream);
      const localKey     = localStream ? _liveStreamKey(localStream) : null;

      const parent = (embedIn && typeof embedIn === 'object' && embedIn.appendChild)
        ? embedIn
        : document.body;

      // Use theater mode for live video by default, or the caller's specified mode
      const liveMode = VALID_MODES.includes(mode) ? mode : 'theater';
      const livePlayerUrl = buildPlayerUrl({ url: '', title, type: 'live', mode: liveMode, autoplay: true });

      const iframe = document.createElement('iframe');
      iframe.id = 'dirrm-launch-live-' + Math.random().toString(36).slice(2, 8);
      iframe.src = livePlayerUrl;
      // Same delegation rule as the 'iframe' surface below — see the long note
      // there. The live surface keeps camera+microphone (it carries a
      // MediaStream) and gains the provider feature set, because a live session
      // can still be handed an embeddable provider URL mid-session.
      iframe.allow = 'autoplay; fullscreen; camera; microphone; picture-in-picture; '
                   + 'encrypted-media; clipboard-write; accelerometer; gyroscope; web-share';
      iframe.style.cssText = (embedIn && typeof embedIn === 'object' && embedIn.appendChild)
        ? 'width:100%;height:100%;border:none;background:#000;'
        : 'position:fixed;inset:0;width:100vw;height:100svh;border:none;z-index:9999;background:#000;';
      parent.appendChild(iframe);

      const handle = createHandle({ surface: 'iframe', iframe, popupWin: null, target: iframe });
      activePlayers.set(parent, handle);

      // Wait for the player to signal it's ready, then send the live stream keys.
      // We do NOT wait indefinitely — 10s timeout, then fire anyway.
      let sent = false;
      const sendLoadLive = () => {
        if (sent) return;
        sent = true;
        try {
          iframe.contentWindow.postMessage({
            action: 'loadLive',
            streamKey,
            localStreamKey: localKey || undefined,
            url: '',
            title: title || 'Live',
          }, '*');
        } catch (e) {
          console.warn('[dirrm-launch] loadLive postMessage failed', e);
        }
      };

      // Listen for 'ready' from the iframe, send immediately on receipt.
      const readyListener = (ev) => {
        if (ev.source !== iframe.contentWindow) return;
        const data = ev.data || {};
        if (data.action === 'ready') {
          window.removeEventListener('message', readyListener);
          sendLoadLive();
        }
      };
      window.addEventListener('message', readyListener);
      // Fallback: if 'ready' doesn't arrive in 2s, send anyway (page might be cached)
      setTimeout(() => {
        window.removeEventListener('message', readyListener);
        sendLoadLive();
      }, 2000);

      // Augment handle with setLocalStream for live sessions
      handle.setLocalStream = (ls) => {
        const lk = _liveStreamKey(ls);
        try {
          iframe.contentWindow.postMessage({ action: 'setLocalStream', localStreamKey: lk }, '*');
        } catch (e) { console.warn('[dirrm-launch] setLocalStream postMessage failed', e); }
      };

      return handle;
    }

    if (surface === 'newtab') {
      if (isExtensionContext() && chrome.tabs && chrome.tabs.create) {
        const tab = await chrome.tabs.create({ url: playerUrl, active: true });
        return createHandle({ surface, target: tab, popupWin: null, iframe: null });
      }
      const w = window.open(playerUrl, '_blank');
      return createHandle({ surface, target: w, popupWin: w, iframe: null });
    }

    if (surface === 'popup') {
      if (isExtensionContext() && chrome.windows && chrome.windows.create) {
        const win = await chrome.windows.create({
          url: playerUrl,
          type: 'popup',
          width: popupWidth,
          height: popupHeight,
          focused: true,
        });
        return createHandle({ surface, target: win, popupWin: null, iframe: null });
      }
      const w = window.open(
        playerUrl, 'dirrm-player',
        `width=${popupWidth},height=${popupHeight},menubar=no,toolbar=no,location=no,status=no`
      );
      return createHandle({ surface, target: w, popupWin: w, iframe: null });
    }

    // surface === 'iframe'
    const iframe = document.createElement('iframe');
    iframe.id = 'dirrm-launch-frame-' + Math.random().toString(36).slice(2, 8);
    iframe.src = playerUrl;
    // PERMISSIONS POLICY IS DELEGATED DOWN THE WHOLE FRAME CHAIN, NOT JUST ONE HOP.
    //
    // THE BUG THIS FIXES (task XMB7CTP): "YouTube refuses to embed in DirRM from
    // vintinuum.com". The diagnosis everyone reaches for is X-Frame-Options, and
    // it is WRONG — measured this session, https://www.youtube-nocookie.com/embed/
    // returns NO X-Frame-Options and NO CSP frame-ancestors, so framing from any
    // origin is permitted. The refusal is a PERMISSIONS problem, not a framing one.
    //
    // The real chain when DirRM is embedded (dirrm.html -> player -> provider) is
    // THREE frames deep:
    //   dirrm.html  --allow=...-->  dirrm-player.html  --allow=...-->  youtube
    // A nested frame can only ever receive a feature its PARENT frame was itself
    // granted. The player's own provider iframe (dirrm-player.html loadEmbed)
    // correctly asks for `autoplay; encrypted-media; clipboard-write;
    // accelerometer; gyroscope; picture-in-picture; fullscreen` — but this outer
    // allow list only forwarded four of those, so `clipboard-write`,
    // `accelerometer` and `gyroscope` were silently DENIED one hop further down.
    // YouTube's player treats a denied feature set as a hostile/unsupported
    // embedding context and degrades to its "Video unavailable / watch on
    // YouTube" refusal screen rather than erroring — which is exactly why this
    // read as a framing block and never produced a console error to chase.
    //
    // The list below is kept as a SUPERSET of every feature any provider iframe
    // in loadEmbed() requests. If a provider is ever given a new feature there,
    // it MUST be added here too or it dies silently one frame down.
    iframe.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture; '
                 + 'clipboard-write; accelerometer; gyroscope; web-share';
    iframe.style.cssText = embedIn && embedIn.appendChild
      ? 'width:100%;height:100%;border:none;border-radius:14px;background:transparent;'
      : 'position:fixed;border:none;z-index:9998;box-shadow:0 8px 32px rgba(0,0,0,0.5),0 0 1px rgba(245,166,35,0.3);pointer-events:auto;background:transparent;';
    const floating = !(embedIn && embedIn.appendChild);
    if (floating) fitFloating(iframe, mode);
    const parent = (embedIn && embedIn.appendChild) ? embedIn : document.body;
    parent.appendChild(iframe);

    const handle = createHandle({ surface, iframe, popupWin: null, target: iframe });
    activePlayers.set(parent, handle);
    if (floating) {
      // Nobody else owns this frame: it follows the player's size buttons, and goes when the player is closed.
      handle.on('modeChanged', (m) => fitFloating(iframe, m));
      handle.on('playerClosed', () => iframe.remove());
    }
    return handle;
  }

  // The floating frame is the player's window, so it takes the size the player's own card has in
  // each mode, and never more than the screen has.
  const FLOAT = { main: [520, 340], mini: [380, 320], pip: [320, 214] };
  function fitFloating(iframe, mode) {
    const s = iframe.style, size = FLOAT[mode];
    if (mode === 'theater') {
      Object.assign(s, { inset: '0', width: '100vw', height: '100svh', borderRadius: '0' });
      return;
    }
    const [w, h] = size || FLOAT.main;
    Object.assign(s, {
      inset: 'auto', bottom: '20px', right: `max(8px, min(20px, calc(100vw - ${w + 8}px)))`,
      width: `min(${w}px, calc(100vw - 16px))`, height: `min(${h}px, calc(100svh - 28px))`, borderRadius: '16px',
    });
  }

  // ── CONVENIENCE: play a single URL with default settings ──────────────────
  function play(url, title) {
    return open({ url, title });
  }

  // ── PUBLIC API ────────────────────────────────────────────────────────────
  return {
    open,
    play,
    detectType,
    extractPlayableUrl,
    normalizePlayableUrl,
    extFromUrl,
    buildPlayerUrl,
    isExtensionContext,
    hasDOM,
    CANONICAL_URL,
    VALID_MODES,
  };
}));
