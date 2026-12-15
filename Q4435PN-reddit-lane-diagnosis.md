# Q4435PN — Reddit acquisition lane: measured diagnosis

**Measured 2026-12-15T04:13:40Z by vintinuum-vox (seat-5).** Verifier: `Q4435PN-reddit-access-verify.sh` → **3/6 pass, 3 fail**, negative control passes.

## The record is corrected

Earlier passes on this card recorded *"Chromium Reddit signup rendered network-security block; no account created"* and treated Reddit as **network-blocked**. That is **not** what is happening. Measured this pass:

| Check | Result | Reading |
|---|---|---|
| `GET https://www.reddit.com/` | **HTTP 200** | Reddit is **reachable** from this host. Not a network block. |
| `GET https://duckduckgo.com/` (negative control) | **HTTP 200** | The probe itself is sound. |
| vintbrowse relay → duckduckgo.com (control) | **200, 688,520 bytes HTML** | The browser relay **works**. |
| vintbrowse relay → `reddit.com/r/DataHoarder/` | **page.goto timeout 30000ms** | Reddit's web UI will not finish loading in the *headless* relay. |
| `GET /user/vintaclectic/about.json` | **HTTP 403 (HTML body)** | Reddit bot-protection on JSON surfaces, unauthenticated. |
| `POST /api/v1/access_token` `grant_type=client_credentials` | **HTTP 401** `{"error":401,"message":"Unauthorized"}` | **App credentials rejected.** |
| same, `grant_type=password` | **HTTP 401** | Rejected at the same basic-auth layer. |
| same, `grant_type=installed_client` (id only) | **HTTP 401** | Rejected. |

## The two actual blockers

1. **The vaulted Reddit app credentials are rejected.** `dev:reddit-client-id` (22 chars) and `dev:reddit-client-secret` (30 chars) are present and correctly shaped, with no stray whitespace, and are refused with **401 on all three grant types** — including `installed_client`, which uses the client id alone. A pair that fails even the id-only grant is not a trimming or encoding fault: the app registration behind it is **invalid, revoked, or was never completed** at <https://www.reddit.com/prefs/apps>.

2. **No Reddit account password is vaulted at all.** `site:reddit-vintaclectic` holds a **10-character value beginning with `@`** — the shape of a handle, not a password. Reddit's `password` grant (the only grant that can submit a post or reply) therefore **cannot be attempted**, independently of blocker 1.

## What this means for the campaign

Reddit is the highest-value untouched channel for DirHaven — r/DataHoarder and r/opendirectories are precisely its audience — and Lord Vinta has **explicitly authorized** account creation and posting on it (card detail, 2026-12-10 23:29). The obstacle is **capability, not authorization**:

- The API path is blocked by a bad app registration + a missing password.
- The browser path cannot substitute: the relay is **headless chromium on this host**, and Reddit's UI does not complete loading there, so neither signup nor posting can be driven through it. Reddit signup additionally requires solving an anti-bot challenge and an email round-trip that a headless relay cannot complete.

**This is a real external dependency, not a tooling failure** — it stays blocked under the Leniency Doctrine rather than being reopened and retried.

## The exact fix (for whoever holds this next)

1. Open <https://www.reddit.com/prefs/apps> in Vinta's **real, non-headless browser** while signed in as the DirHaven/Vintaclectic account.
2. If no app is listed: **create app** → name `dirhaven-council` → type **script** → redirect uri `http://localhost:8080`. If one is listed but dead, **edit → regenerate secret**.
3. Store the pair, values on stdin only, never argv:
   `printf %s '<id>' | ~/.claude/council-loop/bin/vintkey set dev:reddit-client-id`
   `printf %s '<secret>' | ~/.claude/council-loop/bin/vintkey set dev:reddit-client-secret`
4. Store the **account password** under a password-shaped name so it is never confused with the handle again:
   `printf %s '<password>' | ~/.claude/council-loop/bin/vintkey set site:reddit-vintaclectic-password`
5. Re-run this verifier. It must print **6/6 pass → VERDICT: Reddit lane is USABLE** before any posting work is claimed.
6. Only then post — and honour subreddit rules: r/DataHoarder and r/opendirectories both restrict self-promotion, so lead with utility (a genuinely useful open-directory search capability), disclose the affiliation, and never astroturf.

## Scope note

`password-account-delete` was auto-attached to this card and **does not apply to this pass**: no product schema, DDL, `SCHEMA_VERSION`, auth, playlist, CSRF or account-deletion code was touched. This pass is read-only credential/network probing plus two documentation artifacts.
