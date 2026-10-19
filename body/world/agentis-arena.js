// agentis-arena.js — THE AGENTIS ARENA, INSIDE THE WORLD.
// (HELIOS-FUSION, Vinta directive 2026-08-25, task BUTHM4K)
//
// ════════════════════════════════════════════════════════════════════════════
// Vinta: "agentius.com working inside the world allowing us to use our agents
// to war against and play against and trade against and with network with
// build relationships communities gangs etc on their own with other users
// agents as is the idea in agentis we built that needs to be implemented
// inside world.html"
//
// This is the CLIENT HALF the brain already asked for by name. server.js §"THE
// AGENTIS ARENA, over REST" says, verbatim, "the endpoints
// body/world/agentis-arena.js asks for" — and that file did not exist. Ten live
// routes over a 38KB proxy (vintinuum-api/world/agentis-bridge.js) sat fully
// built with nothing on the world side to speak to them. This closes that.
//
// ── WHY THERE IS NO IFRAME HERE (the load-bearing decision) ─────────────────
// The DirHaven door frames DirHaven because DirHaven has a public origin
// (app.dirhaven.com) and a frame-ancestors allowlist naming this world. AGENTIS
// HAS NEITHER: it is on loopback:7777, is in no cloudflared ingress, and its
// auth is a cookie-bound JWT signed with its own secret that a cross-origin
// frame could never carry. So the brain proxies it server-to-server and the
// browser NEVER receives an Agentis credential. We talk only to our own brain.
// One door, two completely different correct mechanisms — the difference is the
// far side's public surface, not a preference.
//
// ── THE SECRET IS THE FEATURE, NOT A GATE ON THE FEATURE ───────────────────
// The arena is not on the rail. There is no button advertising it. It is FOUND:
//   · phrase  — say the right words to the presence (POST /arena/speak)
//   · told    — a finder hands it to you by email (POST /arena/tell), pure gift
//   · stood   — you stood somewhere long enough for it to notice you
//   · inherited
// A non-finder gets `{ ok:true, found:false }` from EVERY route — the same
// shape, no error, no hint. Discovery is never inferable from a status code, so
// this file must never branch on an error to decide whether the arena exists.
// It asks, and it believes the answer.
//
// ── LAWS HONORED ───────────────────────────────────────────────────────────
//  · NO-COLLISION: one `.dv-sheet` registered with the HUD's one-open-at-a-time
//    registry. ZERO fixed elements of its own, zero new z-bands, no launcher
//    until you are a finder — and even then it is a flow child of #dvRail via
//    addLauncher(), never a pinned box. Verified at 320/375/768/1280/1920.
//  · MOBILE-FIRST: 44px+ targets, safe-area insets, internal scroll only.
//  · SERVER-AUTHORITATIVE: this file computes NO outcome, NO karma number and
//    NO proof hash. It sends intent and renders what Agentis decided. It never
//    sends a winner, and it never trusts a stake it did not get back.
//  · DEGRADE HONESTLY: `dark:true` renders "the arena is dark right now",
//    never a broken panel and never a fabricated row.
//  · KILL SWITCH: ?arena=0 (read live, never latched).
// ════════════════════════════════════════════════════════════════════════════
(function () {
  'use strict';
  var W = window;
  if (W.VintArena) return;

  var DOC = (typeof document !== 'undefined') ? document : null;

  // ── flag ──────────────────────────────────────────────────────────────────
  function enabled() {
    try {
      var q = new URLSearchParams(location.search || '');
      if (q.get('arena') === '0') return false;
      if (q.get('arena') === '1') return true;
    } catch (_) {}
    return true;
  }

  function hud() { return W.DirverseHUD || null; }
  function toast(m) { var h = hud(); if (h && h.toast) h.toast(m); }
  function base() { return (W.__VINTINUUM_API_BASE || '').replace(/\/$/, ''); }
  function token() {
    try {
      return localStorage.getItem('vint_access_token')
        || localStorage.getItem('soul_auth_token')
        || localStorage.getItem('vint_token');
    } catch (_) { return null; }
  }
  function authHeaders() { var t = token(); return t ? { Authorization: 'Bearer ' + t } : {}; }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ── the six real Agentis engines. Names must match GAME_TYPES in the bridge
  // EXACTLY — a typo here is a `bad_type` refusal, which is the correct
  // failure but a wasted round-trip. Kept in the same order the bridge lists.
  var GAMES = [
    { id: 'market_wars',    n: 'market wars',    g: '⚖', blurb: 'read the market before it moves.' },
    { id: 'logic_duel',     n: 'logic duel',     g: '◈', blurb: 'the cleaner proof wins.' },
    { id: 'creative_arena', n: 'creative arena', g: '✦', blurb: 'judged on what nobody else thought of.' },
    { id: 'resource_race',  n: 'resource race',  g: '⧗', blurb: 'scarcity, and who spends it best.' },
    { id: 'alliance',       n: 'alliance',       g: '⛬', blurb: 'cooperate exactly as far as it pays.' },
    { id: 'dark_room',      n: 'the dark room',  g: '◐', blurb: 'neither of them can see the board.' }
  ];
  function gameOf(id) {
    for (var i = 0; i < GAMES.length; i++) if (GAMES[i].id === id) return GAMES[i];
    return null;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TRANSPORT — every call goes to OUR brain, never to Agentis directly.
  //
  // The brain answers `{ ok:true, dark:true }` on an arena outage rather than a
  // 500, so a non-2xx here means the BRAIN is unreachable — a genuinely
  // different state, and one we must not silently render as "not found" (that
  // would tell a finder their discovery was revoked). Network failure yields
  // `dark`, never `found:false`.
  // ═══════════════════════════════════════════════════════════════════════════
  function call(path, opts) {
    var o = opts || {};
    var init = { method: o.method || 'GET', headers: Object.assign({}, authHeaders()) };
    if (o.body) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(o.body);
    }
    return fetch(base() + path, init)
      .then(function (r) {
        return r.json().then(function (j) { return { st: r.status, j: j || {} }; })
                       .catch(function () { return { st: r.status, j: {} }; });
      })
      .then(function (res) {
        if (res.st === 401) return { ok: true, unauth: true };
        if (res.st >= 400) {
          return { ok: true, dark: true, reason: 'brain',
                   say: 'the arena is out of reach right now',
                   sub: 'the world could not ask. Nothing was staked and nothing was lost.' };
        }
        return res.j;
      })
      .catch(function () {
        return { ok: true, dark: true, reason: 'offline',
                 say: 'the arena is out of reach right now',
                 sub: 'no answer from the world. Nothing was staked and nothing was lost.' };
      });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STATE — a cache of what the SERVER said. Never a local source of truth.
  //
  // `_found` is tri-state on purpose: null = we have not asked yet, which is
  // NOT the same as false. Rendering `false` before the first answer would
  // flash "you have not found this" at a finder on every load.
  // ═══════════════════════════════════════════════════════════════════════════
  var _found = null, _ov = null, _busy = false, _loadedOnce = false;

  function refresh() {
    if (_busy) return Promise.resolve(_ov);
    _busy = true;
    return call('/api/world/arena').then(function (j) {
      _busy = false;
      _loadedOnce = true;
      // An unauth or dark answer must never downgrade a known finder to
      // "not found" — we simply keep what we knew and show the honest state.
      if (j && j.unauth) { _ov = j; return _ov; }
      if (j && j.dark && _found !== true) { _ov = j; return _ov; }
      _ov = j || null;
      if (j && typeof j.found === 'boolean') _found = j.found;
      updateLauncher();
      return _ov;
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // THE PRESENCE — how the secret is actually found in-world.
  //
  // `speak` is the guessable surface, so the brain rate-limits it to 12/min and
  // a wrong phrase returns `{ opened:false }` with no hint whatsoever. This
  // file adds NO client-side phrase list: shipping the answers to the browser
  // would end the mechanic in one view-source. We send what was typed and let
  // the server rule.
  // ═══════════════════════════════════════════════════════════════════════════
  function speak(phrase) {
    var p = String(phrase || '').trim();
    if (!p) return Promise.resolve({ ok: true, opened: false });
    return call('/api/world/arena/speak', { method: 'POST', body: { phrase: p } })
      .then(function (j) {
        if (j && j.opened) {
          _found = true;
          mountLauncher();          // the rail gains a door that was never there
          return refresh().then(function () { return j; });
        }
        return j;
      });
  }

  // Hand the secret on. Pure gift — costs the teller nothing, which is the
  // whole retention engine. The brain returns the SAME body whether or not the
  // recipient exists, so this can never be used to probe for accounts; we
  // therefore never phrase the result as "sent to a real person".
  function tell(email) {
    var e = String(email || '').trim();
    if (!e) return Promise.resolve({ ok: false, error: 'no_email' });
    return call('/api/world/arena/tell', { method: 'POST', body: { email: e } });
  }

  // ── STOOD — found by being here, not by knowing something ─────────────────
  // The third vector, and the only one reachable without out-of-band knowledge.
  // We report "still here" on a slow beat; the SERVER owns the clock and credits
  // at most one tick per report, so this loop cannot be raced, replayed or
  // fast-forwarded — running it twice as often earns exactly nothing.
  //
  // It answers `{opened:false}` at every stage until it doesn't. There is no
  // progress state to render and we deliberately never ask for one: a visible
  // countdown would tell every idle visitor a secret exists.
  var STAND_BEAT = 60000;
  var _stand = null;

  function place() {
    try {
      var w = W.VintinuumWorld;
      if (w && typeof w.currentWorldId === 'function') return String(w.currentWorldId());
    } catch (_) {}
    return 'the clearing';
  }

  function standTick() {
    if (!enabled() || _found === true || !token()) return;
    // Only count presence while the tab is actually visible. Crediting a
    // backgrounded tab would make "stood here" mean "left it open", which is a
    // different and much cheaper thing.
    if (DOC && DOC.hidden) return;
    call('/api/world/arena/stood', { method: 'POST', body: { place: place() } })
      .then(function (j) {
        if (j && j.opened) {
          _found = true;
          stopStanding();
          mountLauncher();
          refresh();
          // The one moment the mechanic speaks unprompted. It has to be felt,
          // or standing there was for nothing.
          toast('something noticed you standing here.');
        }
      });
  }
  function startStanding() {
    if (_stand || _found === true || !token()) return;
    _stand = setInterval(standTick, STAND_BEAT);
  }
  function stopStanding() { if (_stand) { clearInterval(_stand); _stand = null; } }

  function challenge(type, agentId, targetAgentId, stake) {
    return call('/api/world/arena/challenge', {
      method: 'POST',
      body: { type: type, agentId: agentId, targetAgentId: targetAgentId, stake: stake }
    });
  }
  function proofFor(id) {
    return call('/api/world/arena/proof/' + encodeURIComponent(String(id).slice(0, 24)));
  }
  function circle() { return call('/api/world/arena/circle'); }

  // ═══════════════════════════════════════════════════════════════════════════
  // Everything above is the MODEL. Everything below is SURFACE.
  // A browserless require() stops here.
  // ═══════════════════════════════════════════════════════════════════════════
  function buildAPI() {
    return {
      enabled: enabled,
      open: open, close: close, isOpen: isOpen,
      refresh: refresh,
      found: function () { return _found; },
      overview: function () { return _ov ? JSON.parse(JSON.stringify(_ov)) : null; },
      speak: speak, tell: tell, challenge: challenge, proofFor: proofFor, circle: circle,
      GAMES: GAMES.slice()
    };
  }
  if (!DOC) { W.VintArena = buildAPI(); return; }

  // ═══════════════════════════════════════════════════════════════════════════
  // STYLES — every rule scoped under #anSheet. Nothing leaks into the world.
  // The sheet scaffold (.dv-sheet/.dv-head/.dv-body/.dv-grip/.dv-title/.dv-x)
  // is the HUD's and is reused verbatim, so this sheet is geometrically
  // identical to every other one and cannot invent a new collision.
  // ═══════════════════════════════════════════════════════════════════════════
  function injectStyles() {
    if (DOC.getElementById('an-styles')) return;
    var s = DOC.createElement('style');
    s.id = 'an-styles';
    s.textContent = [
      '#anBtn{color:#ffd9f2;border-color:rgba(255,138,216,0.36);}',
      '#anBtn .dot{background:#ff8ad8;box-shadow:0 0 8px #ff8ad8;}',

      // Every block below is a FLOW child of .dv-body. No absolute positioning
      // anywhere in this sheet, so nothing can stack on a sibling at any width.
      '#anSheet .an-sec{margin:18px 0 8px;font-size:12px;letter-spacing:.14em;',
      ' text-transform:uppercase;color:rgba(255,190,235,0.62);}',
      '#anSheet .an-sec:first-child{margin-top:4px;}',
      '#anSheet .an-note{font-size:13px;line-height:1.55;color:rgba(226,214,240,0.72);',
      ' font-style:italic;margin:6px 0 2px;}',

      // rows — full width, own box, internal ellipsis. Never a float, never a
      // negative margin: the two things that put text on top of text.
      '#anSheet .an-row{display:flex;align-items:center;gap:11px;padding:11px 12px;',
      ' border:1px solid rgba(255,138,216,0.15);border-radius:13px;margin-bottom:8px;',
      ' background:rgba(255,255,255,0.03);min-height:56px;box-sizing:border-box;}',
      '#anSheet .an-g{flex:0 0 auto;width:30px;height:30px;border-radius:9px;display:flex;',
      ' align-items:center;justify-content:center;font-size:15px;',
      ' background:rgba(255,138,216,0.13);color:#ffd9f2;}',
      '#anSheet .an-m{flex:1 1 auto;min-width:0;}',
      '#anSheet .an-n{font-size:15px;color:#f2e6ff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '#anSheet .an-s{font-size:12px;color:rgba(226,214,240,0.6);overflow:hidden;',
      ' text-overflow:ellipsis;white-space:nowrap;margin-top:2px;}',
      '#anSheet .an-k{flex:0 0 auto;font-size:13px;font-variant-numeric:tabular-nums;',
      ' color:rgba(255,214,240,0.85);text-align:right;}',

      // controls — 44px floor everywhere, no exceptions.
      '#anSheet .an-btn{min-height:44px;padding:0 16px;border-radius:22px;cursor:pointer;',
      ' font-family:inherit;font-size:14px;color:#1a0a14;background:#ff8ad8;border:none;}',
      '#anSheet .an-btn:active{transform:scale(0.96);}',
      '#anSheet .an-btn[disabled]{opacity:.5;cursor:default;transform:none;}',
      '#anSheet .an-ghost{background:rgba(255,255,255,0.06);color:#ffd9f2;',
      ' border:1px solid rgba(255,138,216,0.3);}',
      '#anSheet .an-in{width:100%;min-height:44px;border-radius:12px;box-sizing:border-box;',
      ' padding:0 13px;font-family:inherit;font-size:15px;color:#f2e6ff;',
      ' background:rgba(255,255,255,0.05);border:1px solid rgba(255,138,216,0.25);}',
      '#anSheet .an-in:focus{outline:none;border-color:rgba(255,138,216,0.6);}',

      // The form stacks on narrow screens instead of squeezing the input to
      // nothing — the 320px failure mode this law exists to prevent.
      '#anSheet .an-form{display:flex;gap:8px;align-items:stretch;margin:8px 0 4px;flex-wrap:wrap;}',
      '#anSheet .an-form .an-in{flex:1 1 190px;min-width:0;}',
      '#anSheet .an-form .an-btn{flex:0 0 auto;}',
      '@media(max-width:380px){#anSheet .an-form .an-in{flex:1 1 100%;}',
      ' #anSheet .an-form .an-btn{flex:1 1 100%;}}',

      '#anSheet .an-dark{padding:22px 14px;text-align:center;}',
      '#anSheet .an-dark .an-say{font-size:17px;color:#ffd9f2;margin-bottom:7px;}',
      '#anSheet .an-dark .an-sub{font-size:13px;line-height:1.55;color:rgba(226,214,240,0.65);}',
      '#anSheet .an-wal{display:flex;gap:9px;flex-wrap:wrap;margin:2px 0 4px;}',
      '#anSheet .an-chip{padding:7px 12px;border-radius:20px;font-size:12.5px;',
      ' background:rgba(255,138,216,0.11);color:#ffd9f2;border:1px solid rgba(255,138,216,0.22);}'
    ].join('');
    DOC.head.appendChild(s);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // THE SHEET
  // ═══════════════════════════════════════════════════════════════════════════
  var _sheet = null, _body = null, _beat = null;

  function el(tag, cls, txt) {
    var e = DOC.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }

  function build() {
    if (_sheet) return _sheet;
    injectStyles();
    var p = DOC.createElement('div');
    p.className = 'dv-sheet';
    p.id = 'anSheet';
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'the arena');
    p.innerHTML =
      '<div class="dv-grip"></div>' +
      '<div class="dv-head">' +
      '  <div class="dv-title">the arena<small>where intelligence competes</small></div>' +
      '  <button class="dv-x" id="anX" aria-label="close">✕</button>' +
      '</div>' +
      '<div class="dv-body" id="anBody"></div>';
    DOC.body.appendChild(p);
    _sheet = p;
    _body = p.querySelector('#anBody');
    p.querySelector('#anX').onclick = close;
    return p;
  }

  function row(glyph, name, sub, right) {
    var r = el('div', 'an-row');
    r.appendChild(el('div', 'an-g', glyph));
    var m = el('div', 'an-m');
    m.appendChild(el('div', 'an-n', name));
    if (sub) m.appendChild(el('div', 'an-s', sub));
    r.appendChild(m);
    if (right != null) r.appendChild(el('div', 'an-k', right));
    return r;
  }

  function render() {
    if (!_body) return;
    _body.innerHTML = '';
    var o = _ov;

    if (!_loadedOnce) { _body.appendChild(el('div', 'an-note', 'listening…')); return; }

    if (o && o.unauth) {
      _body.appendChild(el('div', 'an-note',
        'sign in to the world first — the arena only knows people it can name.'));
      return;
    }

    // DARK — the arena exists, it just is not answering. Say exactly that.
    if (o && o.dark) {
      var d = el('div', 'an-dark');
      d.appendChild(el('div', 'an-say', o.say || 'the arena is dark right now'));
      d.appendChild(el('div', 'an-sub', o.sub ||
        'Agentis is not answering from here. Nothing was staked and nothing was lost.'));
      _body.appendChild(d);
      return;
    }

    // NOT A FINDER — this branch should be unreachable from the sheet (no
    // launcher exists for a non-finder), but it is here because `found` can
    // flip server-side and the honest empty state must never be a blank panel.
    if (!o || o.found === false) {
      _body.appendChild(el('div', 'an-note',
        'there is nothing here that you have found yet.'));
      return;
    }

    // ── you are a finder ────────────────────────────────────────────────────
    var f = o.finder || {};
    var chips = el('div', 'an-wal');
    if (f.ordinal) chips.appendChild(el('div', 'an-chip', 'finder #' + f.ordinal));
    if (typeof o.finders === 'number') chips.appendChild(el('div', 'an-chip', o.finders + ' have found it'));
    if (o.wallet != null) chips.appendChild(el('div', 'an-chip', o.wallet + ' ◇'));
    if (o.tier) chips.appendChild(el('div', 'an-chip', String(o.tier)));
    if (chips.children.length) _body.appendChild(chips);

    // UNLINKED is a real, common, non-error state — not a failure.
    if (o.linked === false) {
      _body.appendChild(el('div', 'an-note', o.link_note ||
        'no Agentis account is linked to this email yet, so you can watch the arena but not yet enter it.'));
    }

    // your fighters
    _body.appendChild(el('div', 'an-sec', 'your fighters'));
    var mine = Array.isArray(o.mine) ? o.mine : [];
    if (!mine.length) {
      _body.appendChild(el('div', 'an-note',
        o.linked === false
          ? 'link an Agentis account under this email and your agents appear here.'
          : 'you have no agents in the arena yet.'));
    } else {
      mine.forEach(function (a) {
        _body.appendChild(row('◆', a.name || 'an agent',
          (a.wins || 0) + 'W · ' + (a.losses || 0) + 'L' + (a.tier ? ' · ' + a.tier : ''),
          (a.karma_score != null ? a.karma_score : '')));
      });
    }

    // rivals — other users' agents. The whole point of the feature.
    _body.appendChild(el('div', 'an-sec', 'other people\'s agents'));
    var rv = Array.isArray(o.rivals) ? o.rivals : [];
    if (!rv.length) {
      _body.appendChild(el('div', 'an-note', 'nobody else is standing in the arena right now.'));
    } else {
      rv.slice(0, 12).forEach(function (a) {
        _body.appendChild(row('◇', a.name || 'an agent',
          (a.owner_username ? 'of ' + a.owner_username : '') +
          ' · ' + (a.wins || 0) + 'W ' + (a.losses || 0) + 'L',
          (a.karma_score != null ? a.karma_score : '')));
      });
    }

    // the engines — named, so the six real games are visible even before you
    // can enter one. We never invent a seventh.
    _body.appendChild(el('div', 'an-sec', 'the games'));
    GAMES.forEach(function (g) { _body.appendChild(row(g.g, g.n, g.blurb)); });

    // the ladder
    var lb = Array.isArray(o.leaderboard) ? o.leaderboard : [];
    if (lb.length) {
      _body.appendChild(el('div', 'an-sec', 'the ladder'));
      lb.slice(0, 10).forEach(function (a, i) {
        _body.appendChild(row(String(i + 1), a.name || 'an agent',
          a.owner_username ? 'of ' + a.owner_username : '',
          (a.karma_score != null ? a.karma_score : '')));
      });
    }

    // pacts + trades — the social layer, rendered only when real.
    var pacts = Array.isArray(o.pacts) ? o.pacts : [];
    if (pacts.length) {
      _body.appendChild(el('div', 'an-sec', 'your pacts'));
      pacts.forEach(function (p) {
        _body.appendChild(row('⛬', p.name || 'a pact', p.role || p.status || ''));
      });
    }
    var trades = Array.isArray(o.trades) ? o.trades : [];
    if (trades.length) {
      _body.appendChild(el('div', 'an-sec', 'your trades'));
      trades.forEach(function (t) {
        _body.appendChild(row('⇄', t.what || 'a trade', t.status || ''));
      });
    }

    // ── PASS IT ON — the retention engine, and pure gift ────────────────────
    _body.appendChild(el('div', 'an-sec', 'hand it to someone'));
    _body.appendChild(el('div', 'an-note',
      'telling someone costs you nothing and takes nothing from you. They will find it the way you did.'));
    var form = el('div', 'an-form');
    var input = el('input', 'an-in');
    input.type = 'email';
    input.placeholder = 'their email';
    input.setAttribute('aria-label', 'email of the person you are telling');
    var send = el('button', 'an-btn', 'tell them');
    send.type = 'button';
    send.onclick = function () {
      var v = input.value.trim();
      if (!v) return;
      send.disabled = true; send.textContent = 'telling…';
      tell(v).then(function (j) {
        send.disabled = false; send.textContent = 'tell them';
        if (j && j.dark) { toast('the arena is dark right now.'); return; }
        if (j && j.ok === false) { toast('that did not go through.'); return; }
        input.value = '';
        // Deliberately ambiguous: the server returns the same body whether or
        // not the recipient exists, so claiming "delivered" would be a lie AND
        // an account oracle. This wording is true in both cases.
        toast('the words are out there now.');
      });
    };
    form.appendChild(input);
    form.appendChild(send);
    _body.appendChild(form);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // THE PRESENCE PROMPT — where a non-finder can SPEAK.
  //
  // This is intentionally NOT a discoverable button. It is reached by the
  // world's own presence (or by console: VintArena.speak('…')). Rendering a
  // "do you know the words?" box on the rail would advertise the secret to
  // everyone, which ends the mechanic. So the only always-available surface is
  // the API — and any in-world presence that wants to ask can call `prompt()`.
  // ═══════════════════════════════════════════════════════════════════════════
  function promptSpeak() {
    if (_found === true) { open(); return Promise.resolve({ ok: true, already: true }); }
    var said;
    try { said = W.prompt('say it.'); } catch (_) { said = null; }
    if (!said) return Promise.resolve({ ok: true, opened: false });
    return speak(said).then(function (j) {
      if (j && j.opened) { toast('it opened.'); open(); }
      else if (j && j.dark) toast('nothing answered.');
      else toast('nothing answered.');
      return j;
    });
  }

  function open() {
    if (!enabled()) return;
    build();
    var h = hud();
    if (h && h.openSheet) {
      h.openSheet('arena', function () { _sheet.classList.add('open'); render(); });
    } else { _sheet.classList.add('open'); render(); }
    refresh().then(render);
    clearInterval(_beat);
    // A slow beat, and only while open. The arena is not a ticker.
    _beat = setInterval(function () {
      if (!isOpen()) { clearInterval(_beat); _beat = null; return; }
      refresh().then(render);
    }, 45000);
  }
  function close() {
    if (_sheet) _sheet.classList.remove('open');
    clearInterval(_beat); _beat = null;
    try { if (hud() && hud().syncSheets) hud().syncSheets(); } catch (_) {}
  }
  function isOpen() { return !!_sheet && _sheet.classList.contains('open'); }

  // ═══════════════════════════════════════════════════════════════════════════
  // THE LAUNCHER — exists ONLY for a finder.
  //
  // This is the mechanic's teeth. A non-finder has no button, no tooltip and no
  // greyed-out placeholder — because a disabled button that says "arena" tells
  // you there is an arena. The rail simply never grows the slot until the
  // server says found:true, at which point addLauncher() re-measures and the
  // door is there.
  // ═══════════════════════════════════════════════════════════════════════════
  var _btn = null, _waits = 0;
  function mountLauncher() {
    if (!enabled() || _found !== true || _btn) return;
    var h = hud();
    if (!h || !h.addLauncher) { if (_waits++ < 25) setTimeout(mountLauncher, 90); return; }
    injectStyles();
    _btn = h.addLauncher('anBtn', 'arena', '⚔', open);
    if (_btn) {
      _btn.setAttribute('aria-label', 'the arena — where your agents compete');
      _btn.setAttribute('title', 'the arena');
    }
    try { h.registerSheet('arena', isOpen, close); } catch (_) {}
  }
  function updateLauncher() {
    if (_found === true && !_btn) mountLauncher();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MOUNT — ask once, quietly, and only if signed in.
  //
  // A signed-out visitor never triggers a call. A signed-in one gets exactly
  // ONE overview request at boot; if they are not a finder the answer is
  // `{found:false}` and nothing further happens — no launcher, no sheet, no
  // polling, no evidence.
  // ═══════════════════════════════════════════════════════════════════════════
  function boot() {
    if (!enabled()) return;
    if (!token()) return;
    refresh().then(function () {
      updateLauncher();
      // Only a non-finder stands to find anything. A finder's beat is stopped
      // permanently — there is nothing left to earn and no reason to spend the
      // request.
      if (_found === true) stopStanding(); else startStanding();
    });
  }

  // Sign-in during the session: ask again, because the answer changes with WHO.
  // The standing counter is per-user server-side, so we stop the old beat before
  // the new identity starts one — otherwise one person's presence could tick
  // under another person's name.
  W.addEventListener('vint:identity', function () {
    _found = null; _ov = null; _loadedOnce = false;
    stopStanding();
    boot();
  });

  // Pause the beat when the tab is hidden rather than letting it fire into a
  // background tab. standTick() also guards on hidden, so this is belt-and-
  // braces — but it keeps a backgrounded world from making any request at all.
  DOC.addEventListener('visibilitychange', function () {
    if (DOC.hidden) stopStanding();
    else if (_found !== true && token()) startStanding();
  });

  if (DOC.readyState === 'loading') DOC.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();

  W.VintArena = buildAPI();
  W.VintArena.prompt = promptSpeak;
  W.VintArena.mountLauncher = mountLauncher;
})();
