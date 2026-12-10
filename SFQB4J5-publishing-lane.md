# SFQB4J5 — DirHaven publishing lane for Vox

## Observed result (2026-12-10 UTC)

The prepared Q4435PN **X A introduction was published once** through the existing
DirCoMedia OAuth 1.0a account. The platform receipt is
[2130856220936352202](https://x.com/VintaAI/status/2130856220936352202).
Authenticated post readback matched the returned post ID, pinned author ID and
exact submitted text after expanding the platform's `t.co` URL entity.

| Check | Observed result |
| --- | --- |
| Signed `GET https://api.x.com/2/users/me` | HTTP 200; ID `15806951`, handle `VintaAI`; `x-access-level: read-write` |
| `node tools/vox-publisher/publish.js inspect` | Pinned identity and minimum OAuth1 permission accepted; destination HTTP 200 with DirHaven content; complete campaign-window history contained zero posts |
| `node tools/vox-publisher/publish.js publish` | One creation receipt, ID `2130856220936352202`, published at `2026-12-10T02:44:46.830Z` |
| Immediate authenticated `GET /2/tweets/2130856220936352202?tweet.fields=author_id,entities` | ID, author and expanded text matched; ledger `verified` at `2026-12-10T02:44:47.315Z` |
| Second CLI `publish` invocation | Exit 1, `duplicate_or_unresolved_attempt`; no second platform request issued |
| `node --test tools/vox-publisher/publish.test.js` | 32 tests passed, zero failures; parent independently repeated the same result |
| `git diff --check` | Exit 0 |

Publication is delivery evidence, **not** evidence of reach, clicks, signups,
conversion or revenue. Those measurements remain unknown. No Reddit post, reply,
DM, email, subscription purchase, new account or connector scope upgrade occurred.

## Scope and decision

DECISION: reuse the existing approved DirCoMedia OAuth1 integration through a
local, fixed-campaign command. The personal Vintinuum Twitter connector remains
read-only. The authenticated existing integration was usable despite the earlier
personal-connector catalog audit. This resolves the publishing prerequisite for
this eligible original X post.

ALT: add a new OAuth2 integration and ask for `tweet.read tweet.write users.read`.
That would create avoidable reconnection work. OAuth1's existing `read-write` is
its minimum available posting permission; the new lane rejects read-only,
missing or broader direct-message permission headers. No scope is changed.
UNDO: revert the code commit to remove the local lane. The public publication is
an authorized external action and is **not** undone by reverting code; this
command deliberately provides no delete operation.

The user expressly authorized relevant DirHaven Reddit/X promotion in SFQB4J5.
OAuth availability alone was not treated as consent. The only payload comes from
Q4435PN's prepared X A original post; arbitrary text, reply targets and account
selection are not accepted. The account ID and handle are pinned in code.

## What shipped and how Vox uses it

Implementation: `tools/vox-publisher/publish.js` (Node built-ins, no installation).
Verification: `tools/vox-publisher/publish.test.js`.

Run from this repository/worktree:

```sh
node tools/vox-publisher/publish.js inspect
node tools/vox-publisher/publish.js readback
node --test tools/vox-publisher/publish.test.js
```

`publish` exists but now refuses this already-sent asset. This is deliberate.
For a later eligible original post, add a separately reviewed campaign asset and
preserve the old deduplication records. This task does not enable unrestricted
social posting or automated replies. Vox's next campaign action is a bounded
later read/reply-eligibility review, not another copy of the introduction.

The production command reads only `TWITTER_API_KEY`, `TWITTER_API_SECRET`,
`TWITTER_ACCESS_TOKEN`, and `TWITTER_ACCESS_SECRET` from the existing
`/home/vinta/dircomedia/backend/.env`. It neither copies credentials into this
repository nor prints them. There is no fallback to a different account or token
when authentication fails. Test fixtures use unmistakable fake credentials.

Durable private receipt:

`/home/vinta/.claude/council-loop/state/vox-dirhaven-publisher/15806951-Q4435PN-x-intro-a.json`

All worktree copies use that same absolute state directory. Its owner-only mode
is checked; records use mode 0600. Do not remove or reset this ledger to retry.
The command is manual and bounded, with no scheduled background job or queue.
Stopping invocation immediately stops this lane's activity.

## Failure and duplicate controls

- An exclusive process-shared lock serializes sends. An intent is written with
  exclusive creation and fsynced before POST. A retained pending, rejected,
  uncertain, published or verified record refuses another send.
- A crash may leave a lock. Do not automatically delete it: first inspect the
  intent, the recorded receipt, and platform history. If a receipt exists,
  `readback` performs GETs only. A pending/uncertain attempt needs manual
  reconciliation against the platform before any recovery decision.
- A timeout, 5xx or malformed creation response is uncertain, never permission
  to retry. A 4xx is retained as rejected, including billing/access/rate-limit
  failures. The command does not buy access or change account permissions.
- Credentials go only to the fixed `https://api.x.com` origin; API and destination
  redirects are refused. Destination fetches carry no authorization header.
- Eligibility requires the exact destination to return 2xx with DirHaven content
  and complete platform history since the campaign began on December 9 UTC.
  Truncated pagination or provider errors refuse publication. Existing campaign
  attribution or matching introductory copy also refuses it.
- A platform creation ID is retained even if later readback fails. Only matching
  author and text produces `verified`. Fixture receipts stay in removed temporary
  test directories and are never mixed with the production ledger.
- No public endpoint, arbitrary payload interface, SQL migration, identity/auth
  product change, or global connector modification was introduced. Trust is the
  existing local OS-owner boundary. Local code modification by that same owner
  is not an untrusted web-client interface.

The 32 tests cover identity and permission refusals, bad destinations, malformed
or incomplete history, already-posted content, concurrent and cross-instance
retries, timeout/500 ambiguity, 403/429 rejection, absent receipt, forged readback,
GET-only readback retries, corrupt/symlink/shared-writable state, credential
parsing, fixed-origin signing and absence of credentials at the destination.

## Policy and prerequisites

Official sources checked in this run:

- [X automation rules](https://help.x.com/en/rules-and-policies/x-automation):
  informational original posts are allowed subject to the general rules;
  duplicative/spam activity is prohibited. AI-powered automated replies require
  prior written X approval. This lane cannot send replies or mentions.
- [Create a post](https://docs.x.com/x-api/posts/create-post) and
  [authenticated user lookup](https://docs.x.com/x-api/users/get-my-user): the
  published lane uses these API endpoints with the existing user-context grant.
- [OAuth2 PKCE](https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code):
  retained as the alternative if a future integration needs a new narrow grant.

No missing external prerequisite remains for the executed original-post lane.
Reddit and automated-reply prerequisites were not repaired or bypassed. Future
API permission, balance, revocation or rate-limit failures remain platform
prerequisites, not a reason to silently widen access or purchase a plan.

## Handoff, provenance and delivery limits

Named implementation/security owner: **helios-sec10**, actual inherited dispatch
model **OpenAI/gpt-6-astra**. Parent reviewed the diff and independently ran the
32 tests before the live action. Delegation savings were not measured.

The completion-proof and security-hardening instructions apply and informed the
negative tests and real platform checks. Auto-attached gmail-refresh-vintmail and
password-account-delete are inapplicable: no Gmail refresh, app account deletion,
playlist identity or database startup path changed. Parent read the eight named
precedent cards' proof and answer fields. No throwaway app account was needed.

The parent observed a failing repository `vint-health.sh` baseline unrelated to
this CLI (local port 8767 timeout / keepalive inactive), despite public brain
health returning `ok:true`. The parent is holding the push under repository health
rules. This CLI ran successfully from the assigned worktree; no live web-server
deployment is needed for its verified publication. The worktree Git index is read-only, and hostop grants no Git operation. The parent
preserves the changes on local branch `council/SFQB4J5` using a temporary index
and Git commit-tree in the writable shared Git object store; detached worktree
HEAD is unchanged. Queue, journal and outcome-connector records accompany it.

Teach-forward: the personal connector catalog is not the full inventory of
approved publishing integrations. Inspect the existing marketing integration's
live identity and minimal permission before declaring all publication blocked.
A fixture pass alone is not delivery proof: preserve the real receipt and author/
text readback, and keep reach/conversion explicitly unknown.
