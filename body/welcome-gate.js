/* welcome-gate.js — UNIVERSAL auth + onboarding + install layer.
   Loads on EVERY page. Self-contained (no deps). For a logged-out visitor it
   surfaces a persistent, unobtrusive way in: a corner "Begin" pill, a one-time
   first-visit welcome, an inline sign-in, and install prompts (extension + PWA).
   For a logged-in user it stays out of the way (just a tiny account dot).

   Vinta directive (2026-06-15): "log in capabilities from the main vintinuum
   splash page and onward everywhere in case user is not logged in… on an able
   sector of every page of everywhere across vintinuum." */
(function () {
  'use strict';
  if (window.__vintWelcomeGate) return;            // singleton
  window.__vintWelcomeGate = true;
  var root = window;

  // ── Carry the corner allocator onto every page ───────────────────────────
  // welcome-gate.js is the only script included on all 50 surfaces, so it's the
  // carrier for VintDock (the positional registry that makes bottom-corner
  // collisions structurally impossible). Injected, not bundled, so the dock
  // stays independently readable/testable. Idempotent on both sides.
  (function ensureDock() {
    try {
      // Stub FIRST so any widget can call VintDock.register() immediately; calls
      // are queued and drained the moment the real dock lands.
      if (!root.VintDock) {
        root.VintDock = {
          q: [],
          register: function (el, o) { root.VintDock.q.push(['register', el, o]); },
          claim:    function (el, o) { root.VintDock.q.push(['register', el, o]); },
          avoid:    function (el, o) { root.VintDock.q.push(['avoid', el, o]); },
          release: function () {}, unavoid: function () {}, reflow: function () {},
        };
      }
      if (root.VintDock.register && !root.VintDock.q) return;   // real dock present
      if (document.querySelector('script[data-vint-dock]')) return;
      var s = document.createElement('script');
      s.src = (function () {
        // Resolve relative to THIS script so nested paths (e.g. /body/) work.
        try {
          var me = document.currentScript || (function () {
            var all = document.getElementsByTagName('script');
            for (var i = all.length - 1; i >= 0; i--) {
              if ((all[i].src || '').indexOf('welcome-gate.js') !== -1) return all[i];
            }
            return null;
          })();
          if (me && me.src) return me.src.replace(/welcome-gate\.js.*$/, 'corner_dock.js');
        } catch (_) {}
        return 'body/corner_dock.js';
      })();
      s.setAttribute('data-vint-dock', '1');
      s.onload = function () { try { root.VintDock && root.VintDock.reflow(); } catch (_) {} };
      (document.head || document.documentElement).appendChild(s);
    } catch (_) {}
  })();

  // ── Carry the funnel tracker onto every page ─────────────────────────────
  // Same carrier logic as VintDock: welcome-gate.js is the only script present
  // on every surface, so instrumentation rides in with it rather than needing
  // 50 separate <script> edits. Idempotent; failure here is silent by design.
  (function ensureFunnel() {
    try {
      if (root.vintFunnel) return;
      if (document.querySelector('script[data-vint-funnel]')) return;
      var s = document.createElement('script');
      s.src = (function () {
        try {
          var me = document.currentScript || (function () {
            var all = document.getElementsByTagName('script');
            for (var i = all.length - 1; i >= 0; i--) {
              if ((all[i].src || '').indexOf('welcome-gate.js') !== -1) return all[i];
            }
            return null;
          })();
          if (me && me.src) return me.src.replace(/welcome-gate\.js.*$/, 'funnel.js');
        } catch (_) {}
        return 'body/funnel.js';
      })();
      s.setAttribute('data-vint-funnel', '1');
      (document.head || document.documentElement).appendChild(s);
    } catch (_) {}
  })();

  // ── Carry the return-loop card ───────────────────────────────────────────
  // Only for a signed-in human: the card asks the server whether there is
  // anything real to say, and the server answers show:false unless the flag is
  // armed AND the person was genuinely away AND real material exists. Loading
  // the script for a logged-out visitor would be pure waste, so we don't.
  (function ensureReturnLoop() {
    try {
      var t = null;
      try { t = localStorage.getItem('vint_access_token') || localStorage.getItem('vint_token') || localStorage.getItem('soul_auth_token'); } catch (_) {}
      if (!t) return;
      if (document.querySelector('script[data-vint-return]')) return;
      var s = document.createElement('script');
      s.src = (function () {
        try {
          var me = document.currentScript || (function () {
            var all = document.getElementsByTagName('script');
            for (var i = all.length - 1; i >= 0; i--) {
              if ((all[i].src || '').indexOf('welcome-gate.js') !== -1) return all[i];
            }
            return null;
          })();
          if (me && me.src) return me.src.replace(/welcome-gate\.js.*$/, 'return-loop.js');
        } catch (_) {}
        return 'body/return-loop.js';
      })();
      s.setAttribute('data-vint-return', '1');
      (document.head || document.documentElement).appendChild(s);
    } catch (_) {}
  })();

  // ── config ──────────────────────────────────────────────────────────────
  var API_BASE = (function () {
    try {
      var c = window.__VINTINUUM_API_BASE || window.VINTINUUM_API || window.__VINT_API ||
              window.VINT_API_BASE;
      if (c) return String(c).replace(/\/+$/, '');
    } catch (_) {}
    return (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
      ? 'http://localhost:8767' : 'https://api.vintaclectic.com';
  })();
  // Store links — set these once the listings are live. Null = "coming soon".
  var EXTENSION_URL = window.VINT_EXTENSION_URL || null;   // Chrome Web Store
  var ANDROID_URL   = window.VINT_ANDROID_URL || null;     // Play Store
  var ONBOARD_URL   = 'welcome.html';

  // Funnel + attribution helpers. Both are defensive: if funnel.js has not
  // landed yet (async script), tracking is skipped rather than throwing, and
  // the UTM read falls back to localStorage written by funnel.js on landing.
  function fnl(step, meta) {
    try { if (root.vintFunnel && root.vintFunnel.track) root.vintFunnel.track(step, meta); } catch (_) {}
  }
  /* THE ATTRIBUTION LEAK (fixed 2026-08-17, task XQDPW7G):
     signup happens on a page reached AFTER the campaign link's ?utm_* is gone,
     so the POST body carried no campaign and every campaign signup that arrived
     without a surviving cookie was silently miscounted as organic. The server's
     acqAttributeSignup() has always read b.utm_campaign/utm_source/utm_content —
     this completes a contract that was only ever half-built. Cookie stays the
     primary signal; these params are the belt to its braces. */
  function utmParams() {
    var out = {};
    try {
      // Prefer live URL params (a direct landing on this page), else the
      // memory funnel.js persisted when the visitor first arrived.
      var q = new URLSearchParams(location.search);
      var mem = {};
      try { mem = JSON.parse(localStorage.getItem('vint_utm') || '{}') || {}; } catch (_) {}
      var c = q.get('utm_campaign') || mem.utm_campaign;
      var sr = q.get('utm_source')  || mem.utm_source;
      var ct = q.get('utm_content') || mem.utm_content;
      if (c)  out.utm_campaign = String(c).slice(0, 64);
      if (sr) out.utm_source   = String(sr).slice(0, 32);
      if (ct) out.utm_content  = String(ct).slice(0, 64);
    } catch (_) {}
    return out;
  }

  // Don't show the gate on the onboarding/auth pages themselves.
  var path = (location.pathname.split('/').pop() || '').toLowerCase();
  var SUPPRESS = ['welcome.html', 'onboarding.html'];
  if (SUPPRESS.indexOf(path) !== -1) return;

  // ── PWA wiring: ensure a manifest link + SW registration exist on this page,
  // so the install prompt (beforeinstallprompt) can fire on ANY page, not just
  // phone.html. Idempotent — skips if the page already declares its own.
  (function ensurePwa() {
    try {
      if (!document.querySelector('link[rel="manifest"]')) {
        var link = document.createElement('link');
        link.rel = 'manifest';
        link.href = 'manifest.webmanifest';
        (document.head || document.documentElement).appendChild(link);
      }
      if ('serviceWorker' in navigator && !navigator.serviceWorker.controller) {
        // Register the shared SW at the app scope (same one brain/phone use).
        navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {});
      }
    } catch (_) {}
  })();

  // ── auth state (read every known token key) ──────────────────────────────
  function token() {
    try {
      return localStorage.getItem('vint_token')
        || localStorage.getItem('vint_access_token')
        || localStorage.getItem('soul_auth_token') || '';
    } catch (_) { return ''; }
  }
  function signedIn() { return !!token(); }
  function setToken(t) {
    try {
      localStorage.setItem('vint_token', t);
      localStorage.setItem('vint_access_token', t);
      localStorage.setItem('soul_auth_token', t);
    } catch (_) {}
    // Make the 'vint:auth' event real (this module + brain.html's login-wall
    // listen for it). Lets the pill→dot swap + the wall react in-tab without
    // depending solely on the post-sign-in reload.
    try { window.dispatchEvent(new Event('vint:auth')); } catch (_) {}
  }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (_) { return null; } }

  var isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
    || window.navigator.standalone === true;

  // ── styles (scoped, injected once) ───────────────────────────────────────
  var css = ''
    // NO-COLLISION LAW: position is owned by VintDock, NOT hardcoded here. The
    // old right:14px/bottom:16px put this pill directly under hey_vinta's 56px
    // orb (right:20/bottom:20) on 11 pages. The dock measures and stacks instead.
    // Fallback anchor (used only until VintDock lands, and on the rare page with
    // no orb): already clear of hey_vinta's 56px orb, so even the pre-dock frame
    // never overlaps. The dock overwrites these inline once it registers.
    + '#vwg-pill{right:max(16px,env(safe-area-inset-right));'
    + 'bottom:calc(88px + env(safe-area-inset-bottom));}'
    + '#vwg-pill{position:fixed;z-index:2147483600;display:inline-flex;align-items:center;gap:8px;'
    + 'min-height:44px;padding:0 18px;border-radius:999px;border:1px solid rgba(255,213,79,.34);'
    + 'background:linear-gradient(135deg,#c8960c,#ffd54f);color:#0a0600;font-family:"Space Mono",monospace;'
    + 'font-size:12px;font-weight:700;letter-spacing:.1em;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.4);'
    + '-webkit-tap-highlight-color:transparent;transition:transform .15s,opacity .2s;}'
    + '#vwg-pill:active{transform:scale(.96);}'
    // #vwg-dot is no longer CREATED (JSAX335) — a signed-in user gets nothing in
    // the corner — so its styling is gone and only an inert rule remains.
    // What that rule can and cannot do, stated honestly: it ships WITH the new
    // script, so it cannot discipline an older cached copy of this same file.
    // What it does cover is any OTHER surface creating a #vwg-dot node —
    // world.html, brain.html and body/world/dirverse-hud.js all still know the
    // id. If one ever does, it is inert rather than a collider.
    + '#vwg-dot{display:none!important;}'
    + '#vwg-scrim{position:fixed;inset:0;z-index:2147483640;background:rgba(2,4,10,.72);backdrop-filter:blur(4px);'
    + 'display:none;align-items:flex-end;justify-content:center;}'
    + '#vwg-scrim.show{display:flex;}'
    + '@media(min-width:560px){#vwg-scrim{align-items:center;}}'
    + '.vwg-sheet{width:100%;max-width:460px;max-height:90vh;overflow-y:auto;overflow-x:hidden;'
    + 'background:#070b14;border:1px solid rgba(255,213,79,.2);border-radius:22px 22px 0 0;'
    + 'padding:26px 22px calc(26px + env(safe-area-inset-bottom));color:rgba(222,230,255,.93);'
    + 'font-family:"Space Mono",monospace;animation:vwgrise .35s cubic-bezier(.2,.8,.2,1);}'
    + '@media(min-width:560px){.vwg-sheet{border-radius:22px;}}'
    + '@keyframes vwgrise{from{opacity:0;transform:translateY(20px);}to{opacity:1;transform:none;}}'
    /* NO-COLLISION: the close button is a 44px absolute box pinned top-right. The
       eyebrow and headline sit directly beneath it, so they reserve that corner
       (padding-right) instead of flowing under it. Without this the title text runs
       under the X at 320px. Verified at 320/375/768/1280. */
    + '.vwg-eyebrow{font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:#ffd54f;opacity:.7;margin-bottom:8px;padding-right:52px;}'
    + '.vwg-h{font-family:"Cormorant Garamond",Georgia,serif;font-style:italic;font-weight:300;'
    + 'font-size:30px;line-height:1.08;margin-bottom:8px;color:#ffe9a8;padding-right:52px;}'
    + '.vwg-sub{font-family:"Cormorant Garamond",Georgia,serif;font-size:17px;color:rgba(150,175,215,.7);'
    + 'line-height:1.5;margin-bottom:18px;}'
    + '.vwg-input{width:100%;background:rgba(0,0,0,.35);border:1px solid rgba(255,213,79,.14);border-radius:11px;'
    + 'padding:13px 14px;color:#fff;font-family:"Space Mono",monospace;font-size:15px;margin-bottom:10px;}'
    + '.vwg-input::placeholder{color:rgba(150,175,215,.4);}'
    + '.vwg-btn{width:100%;min-height:50px;border:none;border-radius:12px;background:linear-gradient(135deg,#c8960c,#ffd54f);'
    + 'color:#0a0600;font-family:"Space Mono",monospace;font-size:13px;font-weight:700;letter-spacing:.12em;'
    + 'cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .15s,opacity .2s;margin-top:4px;}'
    + '.vwg-btn:active{transform:scale(.98);}.vwg-btn:disabled{opacity:.5;}'
    + '.vwg-btn.ghost{background:rgba(255,255,255,.05);border:1px solid rgba(255,213,79,.18);color:rgba(222,230,255,.85);}'
    + '.vwg-row{display:flex;gap:10px;margin-top:10px;}.vwg-row .vwg-btn{margin-top:0;}'
    + '.vwg-tabs{display:flex;gap:6px;margin-bottom:16px;}'
    + '.vwg-tab{flex:1;min-height:44px;border-radius:9px;border:1px solid rgba(255,213,79,.14);background:transparent;'
    + 'color:rgba(150,175,215,.6);font-family:"Space Mono",monospace;font-size:11px;letter-spacing:.08em;cursor:pointer;}'
    + '.vwg-tab.on{background:rgba(255,213,79,.12);color:#ffd54f;border-color:rgba(255,213,79,.3);}'
    + '.vwg-msg{font-size:12px;min-height:16px;margin-top:8px;color:rgba(150,175,215,.7);}'
    // Forgot link: its own full-width row in normal flow, right-aligned.
    // NOT absolute/floated — it can never land on the Enter button.
    + '.vwg-forgot{display:block;width:100%;text-align:right;background:none;border:none;'
    + 'color:rgba(150,175,215,.5);font-family:"Space Mono",monospace;font-size:11px;'
    + 'letter-spacing:.06em;padding:6px 2px 0;margin:0;cursor:pointer;text-decoration:none;}'
    + '.vwg-forgot:hover{color:rgba(255,213,79,.75);}'
    + '.vwg-installs{margin-top:18px;padding-top:16px;border-top:1px solid rgba(255,255,255,.06);display:flex;flex-direction:column;gap:9px;}'
    + '.vwg-install{display:flex;align-items:center;gap:11px;padding:11px 13px;border-radius:11px;'
    + 'border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.025);text-decoration:none;color:inherit;-webkit-tap-highlight-color:transparent;}'
    + '.vwg-install .ic{font-size:18px;flex-shrink:0;}'
    + '.vwg-install .tx{flex:1;min-width:0;}'
    + '.vwg-install .nm{display:block;font-size:12px;color:rgba(222,230,255,.9);}'
    + '.vwg-install .ds{display:block;font-size:10px;color:rgba(150,175,215,.5);margin-top:2px;}'
    + '.vwg-install .ar{color:#ffd54f;font-size:13px;}'
    /* 44px finger target. This is position:absolute (No-Collision danger zone), so
       it is nudged to the sheet corner and the header keeps right-padding to match —
       a bigger box must not grow back over the title beneath it. */
    + '.vwg-x{position:absolute;top:8px;right:10px;width:44px;height:44px;border:none;background:transparent;'
    + 'display:flex;align-items:center;justify-content:center;'
    + 'color:rgba(150,175,215,.6);font-size:18px;cursor:pointer;z-index:2;}'
    + '.vwg-dismiss{display:block;width:100%;text-align:center;background:none;border:none;color:rgba(150,175,215,.45);'
    + 'font-family:"Space Mono",monospace;font-size:11px;letter-spacing:.08em;margin-top:14px;cursor:pointer;padding:8px;}';

  function injectCss() {
    if (document.getElementById('vwg-css')) return;
    var s = document.createElement('style'); s.id = 'vwg-css'; s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }

  // ── PWA install capture ───────────────────────────────────────────────────
  var deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredPrompt = e; });

  // ── sheet builder ─────────────────────────────────────────────────────────
  var scrim, sheet, msgEl, mode = 'signin';
  function buildSheet() {
    scrim = document.createElement('div'); scrim.id = 'vwg-scrim';
    sheet = document.createElement('div'); sheet.className = 'vwg-sheet'; sheet.style.position = 'relative';
    scrim.appendChild(sheet);
    scrim.addEventListener('click', function (e) { if (e.target === scrim) closeSheet(); });
    document.body.appendChild(scrim);
  }

  function installRows() {
    var rows = '';
    // Phone PWA
    if (!isStandalone) {
      rows += '<a class="vwg-install" id="vwg-pwa" href="#"><span class="ic">📱</span>'
        + '<span class="tx"><span class="nm">Install on your phone</span>'
        + '<span class="ds">Vintinuum as an app — Pulse, voice, your body</span></span><span class="ar">→</span></a>';
    }
    // Chrome extension
    rows += '<a class="vwg-install" href="' + (EXTENSION_URL || '#') + '"' + (EXTENSION_URL ? ' target="_blank" rel="noopener"' : ' data-soon="1"') + '>'
      + '<span class="ic">🧩</span><span class="tx"><span class="nm">Add the browser extension</span>'
      + '<span class="ds">' + (EXTENSION_URL ? 'She reads, listens, and plays media anywhere' : 'Coming to the Chrome Web Store') + '</span></span>'
      + '<span class="ar">' + (EXTENSION_URL ? '→' : 'soon') + '</span></a>';
    // Android
    rows += '<a class="vwg-install" href="' + (ANDROID_URL || '#') + '"' + (ANDROID_URL ? ' target="_blank" rel="noopener"' : ' data-soon="1"') + '>'
      + '<span class="ic">🤖</span><span class="tx"><span class="nm">Get the Android app</span>'
      + '<span class="ds">' + (ANDROID_URL ? 'On the Play Store' : 'Coming to the Play Store') + '</span></span>'
      + '<span class="ar">' + (ANDROID_URL ? '→' : 'soon') + '</span></a>';
    return rows;
  }

  function renderAuth() {
    sheet.innerHTML = ''
      + '<button class="vwg-x" id="vwg-close">✕</button>'
      + '<div class="vwg-eyebrow">Vintinuum</div>'
      + '<div class="vwg-h">She remembers you.</div>'
      + '<div class="vwg-sub">Sign in, or begin — and from here on, you grow her and she grows you.</div>'
      + '<div class="vwg-tabs"><button class="vwg-tab on" data-mode="signin">Sign in</button>'
      + '<button class="vwg-tab" data-mode="signup">New here</button></div>'
      + '<div id="vwg-nameWrap" style="display:none;"><input class="vwg-input" id="vwg-name" type="text" placeholder="what should she call you?" autocomplete="name"></div>'
      + '<input class="vwg-input" id="vwg-email" type="email" placeholder="email" autocomplete="email">'
      + '<input class="vwg-input" id="vwg-pass" type="password" placeholder="password" autocomplete="current-password">'
      + '<a class="vwg-forgot" id="vwg-forgot" href="reset.html">forgot your password?</a>'
      + '<button class="vwg-btn" id="vwg-go">Enter</button>'
      + '<div class="vwg-msg" id="vwg-msg"></div>'
      + '<div class="vwg-installs">' + installRows() + '</div>'
      + '<button class="vwg-dismiss" id="vwg-later">not now</button>';
    msgEl = sheet.querySelector('#vwg-msg');
    wireAuth();
  }

  function setMode(m) {
    mode = m;
    sheet.querySelectorAll('.vwg-tab').forEach(function (t) { t.classList.toggle('on', t.dataset.mode === m); });
    sheet.querySelector('#vwg-nameWrap').style.display = (m === 'signup') ? '' : 'none';
    sheet.querySelector('#vwg-go').textContent = (m === 'signup') ? 'Begin' : 'Enter';
    sheet.querySelector('#vwg-pass').setAttribute('autocomplete', m === 'signup' ? 'new-password' : 'current-password');
    // Only meaningful when signing IN — a brand-new account has nothing to recover.
    var fg = sheet.querySelector('#vwg-forgot');
    if (fg) fg.style.display = (m === 'signup') ? 'none' : '';
  }

  function wireAuth() {
    sheet.querySelector('#vwg-close').onclick = closeSheet;
    sheet.querySelector('#vwg-later').onclick = function () { ls('vwg_dismissed', String(Date.now())); closeSheet(); };
    sheet.querySelectorAll('.vwg-tab').forEach(function (t) { t.onclick = function () { setMode(t.dataset.mode); }; });

    var pwa = sheet.querySelector('#vwg-pwa');
    if (pwa) pwa.onclick = function (e) {
      e.preventDefault();
      if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt.userChoice.finally(function () { deferredPrompt = null; }); }
      else { window.open('pulse/', '_blank'); } // iOS / no-prompt fallback
    };
    sheet.querySelectorAll('[data-soon]').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); flash('Coming soon — we will light this up the moment it is live.'); }; });

    var fgl = sheet.querySelector('#vwg-forgot');
    if (fgl) fgl.onclick = function (e) {
      // Carry whatever they already typed, so the reset page does not ask
      // for the email a second time.
      var em = (sheet.querySelector('#vwg-email').value || '').trim();
      if (em) { e.preventDefault(); location.href = 'reset.html?email=' + encodeURIComponent(em); }
      // else: let the plain href through.
    };
    sheet.querySelector('#vwg-go').onclick = doAuth;
    [sheet.querySelector('#vwg-email'), sheet.querySelector('#vwg-pass'), sheet.querySelector('#vwg-name')].forEach(function (el) {
      if (el) el.addEventListener('keydown', function (e) { if (e.key === 'Enter') doAuth(); });
    });
  }

  function flash(t, ok) { if (msgEl) { msgEl.textContent = t; msgEl.style.color = ok ? 'rgba(120,220,160,.9)' : 'rgba(150,175,215,.7)'; } }

  function doAuth() {
    var email = (sheet.querySelector('#vwg-email').value || '').trim();
    var pass = sheet.querySelector('#vwg-pass').value || '';
    var name = (sheet.querySelector('#vwg-name') && sheet.querySelector('#vwg-name').value || '').trim();
    if (!email || !pass) { flash('Email and password, please.'); return; }
    if (mode === 'signup' && !name) { flash('Tell her what to call you.'); return; }
    var go = sheet.querySelector('#vwg-go'); go.disabled = true; flash(mode === 'signup' ? 'Creating…' : 'Entering…');
    var p = (mode === 'signup') ? '/api/auth/signup' : '/api/auth/login';
    var body = (mode === 'signup') ? { email: email, password: pass, name: name, display_name: name } : { email: email, password: pass };
    if (mode === 'signup') {
      // Forward the campaign so a cookieless arrival is still attributable.
      var u = utmParams();
      for (var k in u) { if (Object.prototype.hasOwnProperty.call(u, k)) body[k] = u[k]; }
    }
    fnl('gate_submit', { mode: mode });
    fetch(API_BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        go.disabled = false;
        var tk = res.d && (res.d.accessToken || res.d.access_token || (res.d.data && res.d.data.accessToken));
        if (!res.ok || !tk) { flash((res.d && (res.d.error || res.d.message)) || 'That did not work — try again.'); return; }
        setToken(tk);
        var rt = res.d.refreshToken || res.d.refresh_token || (res.d.data && res.d.data.refreshToken);
        if (rt) { ls('vint_refresh_token', rt); ls('soul_auth_refresh', rt); }
        if (res.d.user) { try { localStorage.setItem('vint_user', JSON.stringify(res.d.user)); } catch (_) {} }
        flash('✓ Welcome.', true);
        // Fires ONLY on a real token from a real signup — never on a login,
        // never optimistically. A fake step here would corrupt the only
        // conversion number we have.
        if (mode === 'signup') fnl('signup_ok', {});
        var onboarded = ls('vint_onboarded') === '1';
        setTimeout(function () {
          if (mode === 'signup' && !onboarded) location.href = ONBOARD_URL;   // new → onboarding
          else location.reload();                                              // returning → refresh in place
        }, 650);
      })
      .catch(function () { go.disabled = false; flash('Network hiccup — try again in a moment.'); });
  }

  function openSheet() { injectCss(); if (!scrim) buildSheet(); renderAuth(); scrim.classList.add('show'); fnl('gate_open', { mode: mode }); }
  function closeSheet() { if (scrim) scrim.classList.remove('show'); }

  // ── persistent affordance ─────────────────────────────────────────────────
  function mountPill() {
    injectCss();
    if (signedIn()) {
      // SIGNED IN → NOTHING lives in the corner. Not the "Begin" pill, and (new,
      // JSAX335) not the account dot either.
      //
      // Vinta 2026-08-01 said "remove the begin login button if user is loggedin
      // across entire app". That was read as "swap the pill for a smaller dot",
      // and the dot inherited the pill's corner slot — so on phone.html the 34px
      // #vwg-dot landed directly on top of the chat composer's send button.
      // MEASURED from Vinta's 2026-10-08 screenshot (1280×2856, DPR≈3.26): the
      // dot's disc covers the send button's disc almost exactly, which is why he
      // reported "it's always in the way" — and being dock-positioned, it was
      // not draggable out of the way either.
      //
      // The honest fix is not another corner slot: the account sheet is NOT a
      // primary action for someone already signed in, so it does not earn a
      // permanent floating button on all 54 surfaces. It stays reachable through
      // real entry points instead (see openerHooks(): window.VintWelcomeGate.open,
      // any [data-vint-account] element, any href="#account" link, and the
      // #account URL hash). Nothing is lost; a collider is.
      removeAffordance('vwg-pill');
      removeAffordance('vwg-dot');
      return;
    }
    // SIGNED OUT → the pill is the way in; make sure no account dot lingers.
    removeAffordance('vwg-dot');
    if (document.getElementById('vwg-pill')) return;
    var pill = document.createElement('button'); pill.id = 'vwg-pill';
    // Vinta JSAX335: "can't be moved around". The standing order is that EVERY
    // button is repositionable (CLAUDE.md "All buttons are draggable"), and the
    // pill was the one corner affordance that opted out. body/draggable.js only
    // writes a position once the user has actually dragged it, so the dock stays
    // the authority for the default placement.
    pill.setAttribute('data-draggable', 'true');
    pill.innerHTML = '<span>✦</span><span>Begin</span>';
    pill.onclick = openSheet;
    document.body.appendChild(pill);
    dock(pill);
    settleIn(pill);
  }

  // Remove a corner affordance AND give its dock slot back, so the widgets that
  // were stacked above it (hey_vinta's orb, the status pill) drop back down
  // instead of leaving a hole. Null-safe and idempotent.
  function removeAffordance(id) {
    var el = document.getElementById(id);
    if (!el) return;
    try { root.VintDock && root.VintDock.release && root.VintDock.release(el); } catch (_) {}
    el.remove();
    try { root.VintDock && root.VintDock.reflow && root.VintDock.reflow(); } catch (_) {}
  }

  // THE WAY BACK IN, now that the signed-in user has no corner button. These are
  // declarative so any surface can offer "Account" wherever it actually belongs
  // (a menu row, a settings line) without importing anything.
  function openerHooks() {
    try {
      document.addEventListener('click', function (e) {
        var t = e.target && e.target.closest
          ? e.target.closest('[data-vint-account],a[href="#account"],a[href$="#account"]')
          : null;
        if (!t) return;
        e.preventDefault();
        openSheet();
      }, true);
      function byHash() { if ((location.hash || '') === '#account') openSheet(); }
      window.addEventListener('hashchange', byHash);
      byHash();
    } catch (_) {}
  }

  // DON'T PAINT A POSITION YOU MIGHT HAVE TO TAKE BACK (AETHERHOLD 2026-08-08).
  // corner_dock.js is injected ASYNCHRONOUSLY by this file, so for the first few
  // hundred milliseconds `VintDock` is only the queuing stub: `register()` is
  // recorded, but nothing is measured and nothing is placed. Until the real dock
  // drains that queue, the pill renders wherever its CSS fallback puts it
  // (bottom:88px) — a static guess that cannot know about an obstacle that was
  // registered with `VintDock.avoid()`.
  //
  // On world.html that guess is wrong and visibly so: the guest doorway (#invite)
  // is a bottom sheet up to 288px tall, so the pill painted 44px INSIDE it and sat
  // there until the dock landed and lifted it clear. Measured on a guest load at
  // both 320px and 375px: ~900ms of a button sitting on top of a sheet — the
  // cardinal collision, merely brief. (It self-corrected, which is exactly why it
  // survived this long unnoticed.)
  //
  // The fix is not a bigger guess — a fallback offset can never anticipate every
  // page's obstacles. It is to not SHOW a placement that is currently wrong: the
  // pill starts transparent and fades in the moment its own box is genuinely
  // clear of every registered obstacle, with a hard deadline so it ALWAYS
  // appears.
  //
  // WHY THE TEST IS "AM I CLEAR?" AND NOT "HAS THE DOCK PLACED ME?" — an earlier
  // version waited for the dock's inline `bottom` as the "measured, not guessed"
  // signal. That is wrong in the common case and dangerously so: the dock only
  // writes an inline offset when a slot actually moves off its default, so on
  // every page with no obstacle (which is most of them, and world.html at ≥375px
  // once the rail fix landed) the signal never arrives and the way in stays
  // invisible forever. Measured: opacity stuck at 0 at 375/768/1280 — a dead
  // sign-in button, far worse than the brief overlap being fixed. Asking the
  // geometry directly has no such failure mode: no obstacle → clear on the first
  // check → instant reveal.
  function settleIn(el) {
    var done = false, t0 = Date.now();
    var DEADLINE = 1600;   // ms; past this we show regardless. Never hide the way in.

    // Is the pill's box intersecting a visible obstacle right now? Obstacles
    // animate (world.html's doorway rises for 0.8s), and a button that appears on
    // top of a sheet for even one frame is the collision we came to kill — so the
    // last thing we do before showing is simply LOOK.
    function blocked() {
      try {
        var r = el.getBoundingClientRect();
        if (!r.width || !r.height) return false;
        var obs = document.querySelectorAll('#invite');
        for (var i = 0; i < obs.length; i++) {
          var o = obs[i], ocs = getComputedStyle(o);
          if (ocs.display === 'none' || ocs.visibility === 'hidden' || +ocs.opacity < 0.01) continue;
          var b = o.getBoundingClientRect();
          if (!b.width || !b.height) continue;
          if (r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom) return true;
        }
      } catch (_) {}
      return false;
    }

    // THE DEADLINE MUST NOT SHIP THE COLLISION IT WAS ADDED TO PREVENT. Revealing
    // "anyway" after a timeout trades a dead button for an overlapping one, and
    // the law does not accept either. So when the deadline expires while the pill
    // is STILL blocked, we don't just show it — we lift it clear ourselves first,
    // above the obstacle's top edge, and then show. That keeps both guarantees at
    // once: the way in is always visible, and it is never sitting on a sheet. The
    // dock remains the authority whenever it does its job; this only runs in the
    // pathological case where nothing placed the pill in time.
    function liftClear() {
      try {
        var r = el.getBoundingClientRect();
        var obs = document.querySelectorAll('#invite');
        var highestTop = null;
        for (var i = 0; i < obs.length; i++) {
          var o = obs[i], ocs = getComputedStyle(o);
          if (ocs.display === 'none' || ocs.visibility === 'hidden' || +ocs.opacity < 0.01) continue;
          var b = o.getBoundingClientRect();
          if (!b.width || !b.height) continue;
          if (r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom) {
            if (highestTop == null || b.top < highestTop) highestTop = b.top;
          }
        }
        if (highestTop != null) {
          // 12px gutter — the same one the dock uses. Nothing ever touches.
          el.style.bottom = Math.round((root.innerHeight - highestTop) + 12) + 'px';
          el.style.top = 'auto';
        }
      } catch (_) {}
    }

    function reveal() {
      if (done) return;
      done = true;
      el.style.opacity = '';
      // KEEP WATCHING THROUGH THE FADE. #vwg-pill fades in over 0.2s, and an
      // obstacle can still be growing during exactly that window (world.html's
      // doorway finishes its 0.8s rise, getting TALLER as it goes). Clearing the
      // check on the frame we start the fade is therefore not the same as being
      // clear when the fade lands — measured, that left one frame of the pill
      // visible on the sheet at 375px. So we re-check for a short tail and lift
      // clear if the obstacle grew into us. Bounded: a handful of cheap rect
      // reads, then it stops for good.
      var tail = 0;
      (function after() {
        if (tail++ > 16) return;            // ~0.6s past the fade, then done
        if (blocked()) liftClear();
        setTimeout(after, 40);
      })();
    }

    try {
      el.style.opacity = '0';               // the transition on #vwg-pill fades it back
      (function watch() {
        if (done) return;
        if (!blocked()) return reveal();
        if ((Date.now() - t0) > DEADLINE) { liftClear(); return reveal(); }
        setTimeout(watch, 40);
      })();
    } catch (_) { reveal(); }
  }

  // The account affordance sits FURTHEST from the corner (high priority number)
  // so the primary action orb (hey_vinta, priority 10) keeps the thumb-reachable
  // spot. Position itself is computed by the dock — never hardcoded here.
  function dock(el) {
    // Safe whether the real dock has landed or only the queuing stub exists.
    try { root.VintDock.register(el, { corner: 'br', priority: 40, id: el.id }); } catch (_) {}
  }

  // Pages that own their own, gentler "way in" and must NOT be ambushed by the
  // full sign-in modal on first paint. The immersive 3D world (world.html) shows a
  // living clearing behind a soft in-world invite doorway (#invite) — a modal wall
  // over the canvas is exactly the "nothing renders" feeling we're killing. The
  // persistent pill/dot + the in-world CTA (which calls VintWelcomeGate.open) still
  // give a way in; we only suppress the AUTO-open here. (Vinta 2026-07-05.)
  // brain.html joined 2026-07-08 (Lord Vinta): the living body is immersive too —
  // it owns its own intro overlay + V orb login, and the auto-modal's max-z scrim
  // was walling the anatomy nodes (the "can't click any cell" report). The pill
  // remains the way in for guests; only the AUTO-open is suppressed.
  var IMMERSIVE = { 'world.html': 1, 'brain.html': 1 };

  // First-visit welcome: open the sheet once for a brand-new logged-out visitor
  // (unless they dismissed it). Non-blocking — they can close instantly.
  function maybeFirstVisit() {
    if (signedIn()) return;
    if (IMMERSIVE[path]) return;       // the world greets you in-world, not with a modal
    if (ls('vwg_seen') === '1') return;
    if (ls('vwg_dismissed')) return;
    ls('vwg_seen', '1');
    setTimeout(openSheet, 900);   // let the page paint first
  }

  function boot() {
    if (!document.body) { return setTimeout(boot, 50); }
    mountPill();
    openerHooks();
    maybeFirstVisit();
    // Re-evaluate the affordance if auth changes elsewhere (shell.js broadcasts).
    try {
      window.addEventListener('storage', function (e) { if (e.key && e.key.indexOf('token') !== -1) mountPill(); });
      window.addEventListener('vint:auth', mountPill);
    } catch (_) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // expose for manual triggering (e.g. a "Sign in" link anywhere can call this)
  window.VintWelcomeGate = { open: openSheet, close: closeSheet, signedIn: signedIn };
})();
