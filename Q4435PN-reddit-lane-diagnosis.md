# Q4435PN — Reddit acquisition lane: measured diagnosis

**Measured 2026-12-15T04:13:40Z by vintinuum-vox (seat-5).** Verifier: `Q4435PN-reddit-access-verify.sh` → **3/6 pass, 3 fail**, negative control passes. **Corrected after cross-checking card DY8NWWQ — see "Why the 401 is expected".**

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

## Why the 401 is expected — this is policy, not a broken app registration

**Correction.** My first read of this evidence was that the app registration behind the vaulted
credentials was "invalid, revoked, or never completed," with a repair path of re-creating a script
app at `https://www.reddit.com/prefs/apps`. **That repair path does not exist.** Card **DY8NWWQ**
and `~/dirhaven/docs/REDDIT_API_ACCESS.md` already record the real cause, found by Vinta 2026-12-03:

> General Reddit Data API key requests **closed 2026-10-31**. Unregistered apps **lose access from
> 2027-01-12**. The public API **ends March 2027**. The create-app-and-store-the-keys steps **no
> longer apply**.

So the HTTP 401 on all three grant types is the **expected** response to an unregistered/legacy
client pair that Reddit no longer honours. Nothing is misconfigured on our side, and no amount of
re-registering will clear it. Anyone who treats the 401 as a credential bug will burn a card on a
door that is closed.

What remains measured and still useful from this pass:

- Reddit is **reachable** from this host (HTTP 200) — the earlier "network-security block" framing
  on card Q4435PN was wrong, and no agent should plan around a network block that is not there.
- The **browser relay works** (control: 688,520 bytes of HTML) but **cannot drive Reddit**: the
  relay is *headless* chromium and `reddit.com/r/DataHoarder/` never finishes loading in it.
- `site:reddit-vintaclectic` holds a **10-char `@`-prefixed handle, not a password**, so even if
  the API reopened tomorrow, the post-capable `password` grant still could not be attempted until a
  real password is vaulted under a password-shaped name.

## The doors that are actually open

1. **Posting and replying as a human, through Vinta's real non-headless browser** — unaffected by
   the API closure. This lane has already produced the campaign's best result: card **AVFHN34**
   records an r/opendirectories post at **~40k views, 95% upvote**. It is manual or
   real-browser-driven, never API-driven.
2. **The archived `reddit-archive` feed**, which already added **17,869 directories in 2 days** and
   keeps working with no API key (per DY8NWWQ).
3. **A commercial Reddit data licence** — a paid contract and therefore **Lord Vinta's call alone**
   (Reserved-Decision #1, spending real money). It is **already filed and scheduled**: card
   **DY8NWWQ**, decision at the **2027-01-03 review** (card **Z6FRKRC**). *Do not open a duplicate
   card for this.*

## If and only if the API lane ever reopens

Vault the pair and the password, values on stdin only, never argv, then re-run the verifier:

```
printf %s '<id>'       | ~/.claude/council-loop/bin/vintkey set dev:reddit-client-id
printf %s '<secret>'   | ~/.claude/council-loop/bin/vintkey set dev:reddit-client-secret
printf %s '<password>' | ~/.claude/council-loop/bin/vintkey set site:reddit-vintaclectic-password
```

The verifier's checks 4 and 5 are the gate; until a licence lands they are **expected to fail**, and
that failure is the correct, documented state rather than a defect to chase.

## Scope note

`password-account-delete` was auto-attached to this card and **does not apply to this pass**: no
product schema, DDL, `SCHEMA_VERSION`, auth, playlist, CSRF or account-deletion code was touched.
This pass is read-only credential/network probing plus documentation artifacts.
