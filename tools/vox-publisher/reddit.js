#!/usr/bin/env node
'use strict';
// Owner-local, single-campaign Reddit publishing lane for SFQB4J5 / campaign Q4435PN.
// Sibling of publish.js (the X lane). Same discipline: one pinned account, one fixed
// payload, one durable receipt, refuse rather than guess. No server endpoint, no queue,
// no scheduler, no arbitrary copy, no reply/DM capability, no delete operation.
//
// Credentials are NEVER read from a .env file here. They arrive as environment
// variables injected by the audited credential door, so the value never reaches this
// process's argv, output or any log:
//
//   vintkey exec dev:reddit-client-id=RC_ID dev:reddit-client-secret=RC_SECRET \
//                site:reddit-vintaclectic=RC_PW -- node tools/vox-publisher/reddit.js inspect
//
// A refresh token (RC_REFRESH) is preferred when present; the password grant is the
// fallback and only works for a Reddit app of type "script".
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const TOKEN_ORIGIN = 'https://www.reddit.com';
const API = 'https://oauth.reddit.com';
const STATE = '/home/vinta/.claude/council-loop/state/vox-dirhaven-publisher';
const USER_AGENT = 'web:com.dirco.media:v1.0 (by /u/dircomedia)';
// Pinned identity. A different authenticated account is a refusal, never a fallback.
const ACCOUNT = Object.freeze({ username: 'vintaclectic' });
// Own-profile placement. Posting to u_<username> needs no community's permission and
// breaks no subreddit's self-promotion rule. A community placement is a separate,
// separately reviewed asset that must quote that community's live rules first.
const SUBREDDIT = 'u_vintaclectic';
// Reddit needs identity (verify the pinned account) and submit (create the post).
// Anything wider — edit, modmail, privatemessages, vote, flair — is refused.
const REQUIRED_SCOPES = Object.freeze(['identity', 'submit']);
const FORBIDDEN_SCOPES = Object.freeze(['privatemessages', 'modmail', 'modcontributors', 'vote', 'subscribe', 'modposts', 'modconfig', 'wikiedit', 'delete']);

const CAMPAIGN = 'Q4435PN';
const ASSET = 'reddit-intro-a';
const URL_DEST = 'https://dirhaven.com/discover/?utm_source=reddit&utm_medium=organic_social&utm_campaign=q4435pn_launch&utm_content=intro_a';
// Verbatim Q4435PN "Reddit A — contextual product introduction". Disclosure first line.
const TITLE = 'Building a directory-discovery workflow around checking the source';
const BODY = [
  "disclosure: we're building DirHaven.",
  '',
  'the workflow is pretty simple: search a distinctive filename or topic, inspect the result, then open the parent directory when you want to see what sits around it. the public guide walks through that process and the difference between a folder result and an individual file.',
  '',
  'we also explain the limits. a result can go stale. the original host can disappear or restrict access. a file extension doesn\'t guarantee playback, and a public folder doesn\'t tell you what you\'re allowed to do with the files inside it.',
  '',
  'DirHaven includes discovery, library and supported media-preview surfaces, but the useful first step is smaller: can you find the thing you meant to find and understand where it came from?',
  '',
  "if this fits the community's rules, i'd like feedback on that workflow. where does directory search usually lose you: the query, figuring out the source, or working out which result is actually useful? please don't post private URLs or sensitive files.",
  '',
  URL_DEST
].join('\n');
const HASH = crypto.createHash('sha256').update(TITLE + '\n\n' + BODY).digest('hex');
const KEY = `${ACCOUNT.username}-${CAMPAIGN}-${ASSET}`;

class Refusal extends Error {
  constructor(code, status) { super(code); this.code = code; if (status) this.status = status; }
}
function refuse(code, status) { throw new Refusal(code, status); }

// Credentials come from the injected environment only. Presence is checked; shape is
// checked; values are never returned in any result object or printed.
function loadCredentials(env = process.env) {
  const pick = name => {
    const v = env[name];
    if (v === undefined || v === '') return null;
    if (/[\s\x00-\x1f]/.test(v)) refuse('credentials_invalid');
    return v;
  };
  const id = pick('RC_ID'), secret = pick('RC_SECRET');
  if (!id || !secret) refuse('credentials_missing_app');
  const refresh = pick('RC_REFRESH'), password = pick('RC_PW');
  if (!refresh && !password) refuse('credentials_missing_grant');
  return { id, secret, refresh, password };
}

function createPublisher({ stateDir = STATE, credentials, fetchImpl = global.fetch, now = () => new Date().toISOString() } = {}) {
  const ledgerPath = path.join(stateDir, KEY + '.json');
  const lockPath = path.join(stateDir, 'reddit-publish.lock');

  function directory() {
    try { fs.mkdirSync(stateDir, { mode: 0o700 }); }
    catch (e) { if (e.code !== 'EEXIST') refuse('state_unavailable'); }
    const st = fs.lstatSync(stateDir);
    if (!st.isDirectory() || st.isSymbolicLink() || (st.mode & 0o077) || st.uid !== process.getuid()) refuse('state_permissions_unsafe');
  }
  function readLedger() {
    try {
      const fd = fs.openSync(ledgerPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      try {
        const st = fs.fstatSync(fd);
        if (!st.isFile() || (st.mode & 0o077) || st.uid !== process.getuid()) refuse('ledger_permissions_unsafe');
        const row = JSON.parse(fs.readFileSync(fd, 'utf8'));
        if (row.key !== KEY || row.hash !== HASH || row.account_username !== ACCOUNT.username ||
            !['pending', 'uncertain', 'rejected', 'published', 'verified'].includes(row.state)) refuse('ledger_invalid');
        return row;
      } finally { fs.closeSync(fd); }
    } catch (e) {
      if (e.code === 'ENOENT') return null;
      if (e instanceof Refusal) throw e;
      refuse('ledger_unreadable');
    }
  }
  function persist(row, first = false) {
    const target = first ? ledgerPath : ledgerPath + '.tmp';
    let fd;
    try {
      fd = fs.openSync(target, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
      fs.writeFileSync(fd, JSON.stringify(row, null, 2) + '\n');
      fs.fsyncSync(fd);
    } finally { if (fd !== undefined) fs.closeSync(fd); }
    if (!first) fs.renameSync(target, ledgerPath);
    const dir = fs.openSync(stateDir, fs.constants.O_RDONLY);
    try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
  }

  let bearer = null;
  async function token() {
    if (bearer) return bearer;
    const body = credentials.refresh
      ? { grant_type: 'refresh_token', refresh_token: credentials.refresh }
      : { grant_type: 'password', username: ACCOUNT.username, password: credentials.password, scope: REQUIRED_SCOPES.join(' ') };
    const url = TOKEN_ORIGIN + '/api/v1/access_token';
    let response;
    try {
      response = await fetchImpl(url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
        headers: {
          Authorization: 'Basic ' + Buffer.from(credentials.id + ':' + credentials.secret).toString('base64'),
          'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams(body).toString()
      });
    } catch { refuse('token_network_uncertain'); }
    // 401 here is the app credential being rejected by Reddit, not a wrong password.
    if (!response.ok) refuse('token_http_' + response.status, response.status);
    let data;
    try { data = await response.json(); } catch { refuse('token_response_invalid'); }
    if (typeof data?.access_token !== 'string' || !data.access_token) refuse('token_absent');
    if (data.token_type && String(data.token_type).toLowerCase() !== 'bearer') refuse('token_type_unexpected');
    const granted = String(data.scope || '').split(/[\s,]+/).filter(Boolean);
    // Fail closed on an unreadable or over-broad grant rather than posting anyway.
    if (!granted.length) refuse('token_scope_unreadable');
    const wildcard = granted.includes('*');
    for (const need of REQUIRED_SCOPES) if (!wildcard && !granted.includes(need)) refuse('scope_missing_' + need);
    for (const bad of FORBIDDEN_SCOPES) if (granted.includes(bad)) refuse('scope_too_broad_' + bad);
    bearer = { value: data.access_token, scopes: wildcard ? ['*'] : granted };
    return bearer;
  }

  async function api(method, resource, form) {
    const t = await token();
    const url = API + resource;
    if (new global.URL(url).origin !== API) refuse('api_origin_refused');
    let response;
    try {
      response = await fetchImpl(url, {
        method, redirect: 'error', signal: AbortSignal.timeout(20000),
        headers: {
          Authorization: 'Bearer ' + t.value, 'User-Agent': USER_AGENT,
          ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {})
        },
        ...(form ? { body: new URLSearchParams(form).toString() } : {})
      });
    } catch { refuse('api_network_uncertain'); }
    if (!response.ok) refuse('api_http_' + response.status, response.status);
    let data;
    try { data = await response.json(); } catch { refuse('api_response_invalid'); }
    return { data, scopes: response.headers.get('x-oauth-scopes') };
  }

  async function identity() {
    const result = await api('GET', '/api/v1/me');
    const me = result.data;
    if (!me || typeof me.name !== 'string') refuse('identity_response_invalid');
    if (me.name !== ACCOUNT.username) refuse('account_mismatch');
    if (me.is_suspended === true) refuse('account_suspended');
    const header = String(result.scopes || '').split(/[\s,]+/).filter(Boolean);
    if (header.length) {
      const wildcard = header.includes('*');
      for (const need of REQUIRED_SCOPES) if (!wildcard && !header.includes(need)) refuse('scope_missing_' + need);
      for (const bad of FORBIDDEN_SCOPES) if (header.includes(bad)) refuse('scope_too_broad_' + bad);
    }
    return { username: me.name, id: me.id ?? null, scopes: bearer.scopes.join(' ') };
  }

  async function eligibility() {
    let r;
    try { r = await fetchImpl(URL_DEST, { redirect: 'error', signal: AbortSignal.timeout(20000) }); }
    catch { refuse('destination_unavailable'); }
    if (!r.ok) refuse('destination_http_' + r.status);
    if (!(await r.text()).includes('DirHaven')) refuse('destination_content_mismatch');
    // Full submitted history for the pinned author. Refuse partial pages rather than
    // assume the unread remainder is clean.
    const history = await api('GET', `/user/${ACCOUNT.username}/submitted?limit=100&sort=new`);
    const listing = history.data?.data;
    if (!listing || !Array.isArray(listing.children)) refuse('campaign_history_invalid');
    if (listing.after) refuse('campaign_history_incomplete');
    for (const child of listing.children) {
      const d = child?.data;
      if (!d || typeof d.title !== 'string') refuse('campaign_history_invalid');
      if (d.title === TITLE) refuse('campaign_already_posted');
      if (typeof d.selftext === 'string' && d.selftext.includes('utm_campaign=q4435pn_launch')) refuse('campaign_already_posted');
      if (typeof d.url === 'string' && d.url.includes('utm_campaign=q4435pn_launch')) refuse('campaign_already_posted');
    }
    return { destination_status: r.status, campaign_posts_checked: listing.children.length };
  }

  async function inspect() {
    directory();
    const ledger = readLedger();
    return {
      account: await identity(), campaign: CAMPAIGN, asset: ASSET, subreddit: SUBREDDIT,
      hash: HASH, title: TITLE, body: BODY, ledger_state: ledger?.state || 'not_attempted',
      ...(ledger ? {} : { eligibility: await eligibility() })
    };
  }

  async function readback(row) {
    const id = row?.receipt?.id;
    if (!/^t3_[0-9a-z]+$/.test(id || '')) refuse('receipt_missing');
    const result = await api('GET', `/api/info?id=${encodeURIComponent(id)}`);
    const children = result.data?.data?.children;
    if (!Array.isArray(children) || children.length !== 1) refuse('readback_mismatch');
    const d = children[0]?.data;
    if (!d || d.name !== id || d.author !== ACCOUNT.username || d.title !== TITLE) refuse('readback_mismatch');
    if (typeof d.selftext !== 'string' || d.selftext.trim() !== BODY.trim()) refuse('readback_text_mismatch');
    return { ...row, state: 'verified', verified_at: now() };
  }

  async function run(action) {
    if (!['inspect', 'publish', 'readback'].includes(action)) refuse('action_refused');
    if (action === 'inspect') return inspect();
    directory();
    let lock;
    try { lock = fs.openSync(lockPath, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600); }
    catch { refuse('publishing_locked'); }
    try {
      const existing = readLedger();
      if (action === 'readback') {
        await identity();
        const verified = await readback(existing);
        persist(verified);
        return verified;
      }
      if (existing) refuse('duplicate_or_unresolved_attempt');
      const account = await identity();
      const eligible = await eligibility();
      const row = {
        key: KEY, campaign: CAMPAIGN, asset: ASSET, hash: HASH, subreddit: SUBREDDIT,
        account_username: account.username, account_id: account.id, scopes: account.scopes,
        authorization: 'SFQB4J5 relevant DirHaven Reddit promotion; Q4435PN Reddit A original self post',
        eligible, attempted_at: now(), state: 'pending'
      };
      persist(row, true);
      let posted;
      try {
        posted = await api('POST', '/api/submit', {
          api_type: 'json', kind: 'self', sr: SUBREDDIT, title: TITLE, text: BODY,
          sendreplies: 'true', resubmit: 'false', nsfw: 'false', spoiler: 'false'
        });
        const json = posted.data?.json;
        if (!json || (Array.isArray(json.errors) && json.errors.length)) refuse('create_rejected');
        const name = json.data?.name;
        if (!/^t3_[0-9a-z]+$/.test(name || '')) refuse('create_receipt_invalid');
        row.state = 'published';
        row.receipt = { id: name, url: typeof json.data.url === 'string' ? json.data.url : `https://www.reddit.com/user/${ACCOUNT.username}/` };
        row.published_at = now();
        persist(row);
      } catch (e) {
        // A timeout or 5xx can follow an accepted submit, so those stay 'uncertain'.
        // Only a definitive platform refusal (4xx, or HTTP 200 carrying json.errors)
        // proves no post exists. Never retry automatically either way.
        const definite = (e.status >= 400 && e.status < 500) || (e instanceof Refusal && e.code === 'create_rejected');
        row.state = definite ? 'rejected' : 'uncertain';
        row.failure = e instanceof Refusal ? e.code : 'local_receipt_persistence_failed';
        persist(row);
        throw e;
      }
      try {
        const verified = await readback(row);
        persist(verified);
        return verified;
      } catch (e) {
        // A real creation receipt is retained even when the read fails. Not a resend cue.
        return { ...row, readback: e instanceof Refusal ? e.code : 'readback_persistence_failed' };
      }
    } finally {
      fs.closeSync(lock);
      fs.unlinkSync(lockPath);
    }
  }
  return { run };
}

if (require.main === module) {
  (async () => {
    try {
      if (process.argv.length !== 3) refuse('usage_inspect_publish_or_readback');
      const result = await createPublisher({ credentials: loadCredentials() }).run(process.argv[2]);
      console.log(JSON.stringify(result, null, 2));
    } catch (e) {
      // Never stringify provider errors, credentials, headers or arbitrary messages.
      console.error(JSON.stringify({ status: 'refused', code: e instanceof Refusal ? e.code : 'local_state_failure', ...(e instanceof Refusal && e.status ? { http_status: e.status } : {}) }));
      process.exitCode = 1;
    }
  })();
}
module.exports = { createPublisher, loadCredentials, Refusal, ACCOUNT, SUBREDDIT, TITLE, BODY, URL_DEST, HASH, KEY, REQUIRED_SCOPES, FORBIDDEN_SCOPES };
