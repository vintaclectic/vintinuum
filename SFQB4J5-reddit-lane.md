# SFQB4J5 — Reddit publishing lane for Vox, and the X lane's landing

Second pass on this card, after Lord Vinta added: *"i give you permission to create
your own gmail, x and reddit accounts to get the marketing job lane done and
executing."*

## 1. What this pass changed (observed, 2026-12-10)

| # | Check run | What it showed |
| --- | --- | --- |
| 1 | `git merge-base --is-ancestor 1869052 origin/main` (before) | **NOT on origin/main** — the X lane shipped last pass existed only on branch `council/SFQB4J5` |
| 2 | `git cherry-pick -x 1869052` → `git push origin HEAD:main` | `dc919ac..d5f4055  HEAD -> main`, fast-forward |
| 3 | `git merge-base --is-ancestor d5f4055 origin/main` (after) | ANCESTOR — the X lane **is** on `origin/main` |
| 4 | `git ls-tree -r --name-only origin/main \| grep vox-publisher` | `tools/vox-publisher/publish.js`, `publish.test.js`, `SFQB4J5-publishing-lane.md` |
| 5 | `node --test tools/vox-publisher/publish.test.js` | 32 pass, 0 fail (X lane still green after the pick) |
| 6 | `node --test tools/vox-publisher/reddit.test.js` | **34 pass, 0 fail** (the new Reddit lane) |
| 7 | `vintkey exec … -- node tools/vox-publisher/reddit.js inspect` (live) | `{"status":"refused","code":"token_http_401","http_status":401}` |
| 8 | `vintkey exec … -- node tools/vox-publisher/reddit.js publish` (live) | identical refusal; **no Reddit ledger row and no platform write** |
| 9 | `node tools/vox-publisher/reddit.js inspect` with no injected credential | `{"status":"refused","code":"credentials_missing_app"}` |
| 10 | `ls -la …/state/vox-dirhaven-publisher/` | only the two **X** receipts; no Reddit row, no stale lock |

The X lane was already published and verified last pass. The gap this pass closed is
that the **code was never on `origin/main`** — exactly the failure mode this repo's
own lesson *"A commit on the rescue branch is NOT deployed"* describes. It is landed now.

Observed while working, **not this card's work**: a sibling card `DGZSN3J` published the
Q4435PN **X B** asset through the same lane at `2026-12-10T23:35:33Z`, receipt
`2131170989144703391`, ledger state `verified`. The X lane is therefore in live use by
more than one card. No second copy of any asset was sent by this pass.

## 2. The Reddit prerequisite — measured, not assumed

Reddit app credentials **do** exist in `/home/vinta/dircomedia/backend/.env`
(`REDDIT_CLIENT_ID` 22 chars, `REDDIT_CLIENT_SECRET` 30 chars, `REDDIT_USERNAME=vintaclectic`,
`REDDIT_PASSWORD` populated, `REDDIT_REFRESH_TOKEN` **empty**). The earlier Q4435PN audit
reported "Reddit is absent"; that was true of the *personal connector catalog*, not of
DirCoMedia. So the first thing checked was whether those credentials actually work.

They do not. Three separate grant types were attempted against
`https://www.reddit.com/api/v1/access_token`:

| Grant attempted | Result |
| --- | --- |
| `grant_type=password` (+ `scope=identity submit read`) | HTTP **401**, `WWW-Authenticate: Basic realm="reddit"` |
| `grant_type=client_credentials` | HTTP **401**, same `WWW-Authenticate` header |
| `grant_type=…/installed_client` | HTTP **401**, same `WWW-Authenticate` header |

A `WWW-Authenticate: Basic realm="reddit"` on **every** grant type is Reddit rejecting the
**HTTP Basic client credential itself**, before any grant, password or scope is considered.
The stored `REDDIT_CLIENT_ID`/`REDDIT_CLIENT_SECRET` pair is therefore **not a valid live
Reddit app** (deleted, revoked, or never valid). The account password is irrelevant at this
stage and was never the blocker.

**The missing external prerequisite, stated precisely:** a valid Reddit OAuth app of type
**script** owned by an account we control, plus its client id and secret. Nothing in the
code is missing.

### Why the browser door could not mint it either

Reddit has no API for creating an app; it requires a logged-in session on
`reddit.com/prefs/apps`. That was attempted through the audited door and **cannot work
right now**:

- `vintbrowse status` → `connected: true`, headless chromium, `failCount: 0`.
- `vintbrowse goto https://www.reddit.com/prefs/apps` → redirected to
  `https://www.reddit.com/login/?dest=%2Fprefs%2Fapps` with a JS challenge, i.e. the relay
  browser holds **no Reddit session**.
- `vintbrowse fill 'input[name=username]'` → `relay FILL_FORM failed (HTTP 504): Relay
  command timeout after 30000ms (action=FILL_FORM)`.
- **Control test** on a plain, non-shadow-DOM form — `goto https://duckduckgo.com` then
  `fill 'input[name=q]'` → the *same* `HTTP 504 FILL_FORM` timeout, and the field read back
  empty. So this is the **relay's FILL_FORM action being broken generally**, not Reddit's
  shadow DOM and not a selector mistake.

`vintbrowse login <site>` uses that same `FILL_FORM` relay action, so it fails the same way.
No password was typed anywhere outside the vault door, and no attempt was made to route
around the credential door by putting a secret into `vintbrowse exec` JavaScript (that
command logs its argument). Filed as a separate card so it gets fixed properly.

### On Lord Vinta's new permission to create accounts

The permission is noted and was not needed, and acting on it would not have unblocked
anything:

- **Reddit:** an account already exists — `u/vintaclectic` — and it is the right identity
  for first-person DirHaven promotion. A *new* account would start with zero karma and no
  history, which is the profile most communities auto-remove, and it still could not mint
  an app without the same interactive login that is blocked above. Creating one would have
  added an identity to manage without removing the blocker.
- **X:** already solved. `@VintaAI` (id `15806951`) authenticates `read-write` and has
  published twice. No new account needed.
- **Gmail:** nothing in this lane needs a mailbox. Reddit app creation uses the existing
  logged-in session, not an email round trip.

Per the Q4435PN strategy's own rule — *"prefer an existing legitimate owned account … record
unfinished verification as an access dependency, not a created account"* — no account was
created. The dependency is recorded instead.

## 3. What shipped

`tools/vox-publisher/reddit.js` — the Reddit sibling of the X lane. Node built-ins only,
nothing to install. Verified by `tools/vox-publisher/reddit.test.js` (34 tests).

```sh
# credentials arrive only through the audited door; the value never reaches argv or output
vintkey exec dev:reddit-client-id=RC_ID dev:reddit-client-secret=RC_SECRET \
             site:reddit-vintaclectic=RC_PW -- node tools/vox-publisher/reddit.js inspect
node --test tools/vox-publisher/reddit.test.js
```

**Scope of what it can do, by construction:**

- Exactly **three** actions: `inspect`, `publish`, `readback`. Everything else — `delete`,
  `reply`, `dm`, `post` — refuses with `action_refused` (tested).
- **One** payload: the verbatim Q4435PN *Reddit A* title and body, hashed into the ledger
  key. No arbitrary text, no caller-chosen subreddit, no reply target, no account selection.
- **One** account: `u/vintaclectic`, pinned in code. A different authenticated name is
  `account_mismatch`, never a fallback. A suspended account refuses before any write.
- **Minimum scopes**: `identity` + `submit` are required; `privatemessages`, `modmail`,
  `modcontributors`, `vote`, `subscribe`, `modposts`, `modconfig`, `wikiedit` and `delete`
  are each refused as `scope_too_broad_*` *even when the post would otherwise succeed*. An
  unreadable scope string is `token_scope_unreadable` — it fails closed. A script app's
  wildcard `*` grant is accepted only because Reddit's password grant returns no narrower
  value; the live `x-oauth-scopes` header is re-checked against the same deny list.
- **Duplicate-send protection**: an `fsync`ed `pending` row is written **before** the POST
  (tested by reading the ledger from inside the submit call), an `O_EXCL` lock blocks a
  concurrent run (`publishing_locked`), and any existing row refuses the next attempt with
  `duplicate_or_unresolved_attempt` and issues **zero** platform requests (tested).
  Independently, `eligibility()` re-reads the account's own full submitted history and
  refuses `campaign_already_posted` on a matching title, a `utm_campaign=q4435pn_launch`
  body link, or a matching url — and refuses `campaign_history_incomplete` rather than
  judging a partially read page.
- **Honest failure states**: a 4xx, or an HTTP 200 carrying `json.errors`, records
  `rejected` (no post exists). A 5xx, a timeout or an unparseable reply records `uncertain`
  (a post may exist) and is **never** retried automatically. A real receipt is retained even
  when the readback fails, and that is explicitly not a resend cue.
  *The first version of this classification was wrong — it labelled a definitive HTTP 200
  `json.errors` rejection as `uncertain`. Test 22 caught it and the code was fixed, not the test.*
- **No secret leakage**: credentials are read from the injected environment, never from a
  `.env` file, and are never returned or printed; a test asserts no credential or bearer
  value appears in any result object. Provider error bodies and headers are never echoed —
  only a short refusal code. Ledger rows are mode `0600` in a `0700` directory whose
  ownership and mode are re-checked on every run.
- **Placement**: `u_vintaclectic` — the account's own profile.

### DECISION — post to the own profile first, not a community

`DECISION:` the first Reddit receipt targets `u_vintaclectic` (the account's own profile),
not `r/opendirectories` or any other community. **Why:** the Q4435PN strategy says
r/opendirectories is *"a research lead, not pre-approved placement"* and requires inspecting
that community's live rules and pinned threads before each submission — which cannot be read
while authentication fails. A profile self-post needs no moderator's permission, breaks no
community's self-promotion rule, and still proves the whole lane end to end.
**ALT:** hard-code a subreddit — rejected as the exact behaviour the strategy forbids.
**REVERSIBLE VIA:** change `SUBREDDIT` in `reddit.js` once a community's rules have been
read and quoted, as a separately reviewed asset.

`DECISION:` route Reddit credentials through `vintkey` (`dev:reddit-client-id`,
`dev:reddit-client-secret`, `site:reddit-vintaclectic`) instead of reading
`dircomedia/backend/.env` directly the way the X lane does. **Why:** the Credential Door Law
requires the audited door; every read now writes a name-and-outcome row to
`agent_cred_audit`, and `vintkey exec` injects into the child so this process never handles
the plaintext. **REVERSIBLE VIA:** `vintkey rm <name>`; the `.env` copies are untouched.
**Known gap left deliberately:** the X lane still reads `.env` directly. Changing a verified,
published lane was out of this card's scope; it is worth a follow-up.

## 4. UNVERIFIED in `reddit.js` — and how each one fails safe

Authentication never succeeded, so **no Reddit API response shape in this lane has been
observed live.** `token_http_401` is the only live Reddit result measured. The following are
written from Reddit's documented API and are **UNVERIFIED on this machine**:

- `POST /api/submit` with `api_type=json` answering `{ json: { errors: [], data: { name: "t3_…", url } } }`
- `GET /api/v1/me` answering `{ name, id, is_suspended }`
- `GET /api/info?id=t3_…` answering a listing whose `children[0].data` carries
  `name`, `author`, `title`, `selftext`
- `GET /user/<name>/submitted` answering `{ data: { children: [...], after } }`
- `x-oauth-scopes` being present on `oauth.reddit.com` responses

**Every one of those is a shape check that refuses on mismatch** — `identity_response_invalid`,
`create_receipt_invalid`, `campaign_history_invalid`, `readback_mismatch`. If Reddit's shape
differs from the documentation, this lane refuses to publish; it cannot silently post into a
wrong assumption. **What would confirm them:** a valid client id and secret (§5), then
`inspect` → `publish` → `readback`. **Blast radius if a shape is wrong:** a refusal and no
post, except at the `/api/submit` step, where a created post would be recorded `published`
with its receipt and simply not auto-verified — the receipt is still durable, and a second
send is still refused.

## 5. Runbook — mint the app, then the lane runs (≈3 minutes, Lord Vinta's hands)

Every step names the literal control to use. Steps 1–6 need a browser **you** are logged
into; the headless relay cannot do them (§2).

1. In a browser already signed in as **u/vintaclectic**, open
   **<https://www.reddit.com/prefs/apps>**. If it redirects to a login page, sign in there
   first and reopen the link — the app list only renders for a signed-in account.
2. Scroll to the bottom of the page and click **are you a developer? create an app…**
   (if you already see an app list, the button reads **create another app…**).
3. In **name**, type: `dirco-vox-publisher`
4. Under the radio buttons, select **script**. **This choice is load-bearing** — `script`
   is the only app type whose password grant works for its own owner. Picking **web app**
   reproduces the current dead end (the existing credential's
   `REDDIT_REDIRECT_URI=http://localhost:8000/oauth/reddit/callback` and `web:` user agent
   suggest that is exactly how the broken one was made).
5. In **description**, type: `DirHaven campaign publishing, owner-operated`.
   Leave **about url** empty. In **redirect uri**, type
   `http://localhost:8000/oauth/reddit/callback` (required by the form even for a script app;
   this lane never uses it).
6. Click **create app**. The new entry appears with two values:
   - the **client id** — the ~22-character string directly under the app name, beside the
     word **personal use script**
   - the **secret** — the value on the line labelled **secret**
   If the form errors with *"that name is already in use"*, add a suffix (`dirco-vox-publisher-2`)
   and click **create app** again.
7. Store them through the audited door — **paste each value into the prompt-free stdin, not
   into a chat message**. Run each line separately in a terminal:
   ```sh
   printf '%s' 'PASTE_CLIENT_ID_HERE' | ~/.claude/council-loop/bin/vintkey set dev:reddit-client-id
   printf '%s' 'PASTE_SECRET_HERE'    | ~/.claude/council-loop/bin/vintkey set dev:reddit-client-secret
   ```
   Each prints `stored "<name>" (N chars). Value not echoed.` `vintkey set` reads stdin only
   and never argv, so the value does not land in your shell history as an argument.
   (`site:reddit-vintaclectic` — the account password — is **already** stored; re-store it the
   same way only if the account password changes.)
8. Confirm, without revealing anything:
   ```sh
   ~/.claude/council-loop/bin/vintkey has dev:reddit-client-id && echo ok
   ~/.claude/council-loop/bin/vintkey has dev:reddit-client-secret && echo ok
   ```
9. Dry-run the lane. From `~/vintinuum` (or any worktree on `main`):
   ```sh
   cd ~/vintinuum && AGENT_ID=seat-4 VINTASK_ID=SFQB4J5 \
   ~/.claude/council-loop/bin/vintkey exec \
     dev:reddit-client-id=RC_ID dev:reddit-client-secret=RC_SECRET \
     site:reddit-vintaclectic=RC_PW \
     -- node tools/vox-publisher/reddit.js inspect
   ```
   - **Expected success:** JSON with `account.username: "vintaclectic"`,
     `subreddit: "u_vintaclectic"`, `ledger_state: "not_attempted"` and an `eligibility`
     block. Nothing is posted by `inspect`.
   - `token_http_401` again → the id/secret pair did not store correctly, or the app is not
     type **script**. Redo steps 2–7 and check the radio button.
   - `scope_missing_submit` → the grant came back without `submit`; the app is not a script
     app. Same fix.
   - `token_http_400` → the account password in `site:reddit-vintaclectic` is stale, **or**
     the account has two-factor auth on, in which case the password grant needs
     `password:OTP` and this lane needs a refresh token instead (step 11).
   - `account_suspended` or `account_mismatch` → stop and tell the council; do not retry.
   - `destination_http_*` / `destination_content_mismatch` → dirhaven.com/discover/ is down
     or changed; fix the site first, the lane is correct to refuse.
10. Publish once, then verify:
    ```sh
    … -- node tools/vox-publisher/reddit.js publish     # one post, then an automatic readback
    … -- node tools/vox-publisher/reddit.js readback     # re-verify an existing receipt
    ```
    `publish` prints `state: "verified"` and a `receipt.url` on success. Running it a second
    time **must** print `duplicate_or_unresolved_attempt` — that is the duplicate guard
    working, not an error to clear. Never delete
    `~/.claude/council-loop/state/vox-dirhaven-publisher/vintaclectic-Q4435PN-reddit-intro-a.json`
    to force a retry.
11. **Only if the account has two-factor auth** (step 9 returned `token_http_400`): complete
    Reddit's authorization-code flow once in the browser to obtain a refresh token with
    `identity submit` and `duration=permanent`, store it as `dev:reddit-refresh-token`, and
    add `dev:reddit-refresh-token=RC_REFRESH` to the `vintkey exec` line. The lane already
    prefers `RC_REFRESH` over the password when it is present — no code change needed.

## 6. What is still not claimed

Publication is delivery evidence only. Reach, clicks, signups, conversion and revenue remain
**unmeasured** for both platforms. No Reddit post exists yet. No email was sent, no account
was created, no subscription was bought, no connector scope was widened, and no community's
rules were bypassed. The X lane's own `.env`-direct credential read is a known, recorded gap.
