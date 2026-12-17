# Y3CAE2G: vintbrowse fill returned HTTP 504

**State:** fixed, installed, pushed and independently reviewed.

## Cause
FILL_FORM waited 30s for a selector that matched nothing, as long as the caller waits, so the caller saw a bare 504. DuckDuckGo's search box is `textarea[name=q]`; `input[name=q]` no longer exists.

## Change
- `fill` and `login` check that each field is visible (8s) before sending a value. Exit 7 names the live tab's origin and fills nothing.
- `login` re-checks the earlier field before it opens the vault.
- Both fail with exit 5 if the relay does not confirm every field, and `login` then does not submit.
- Vintinuum main `1aae281`, `b0e9703`, `8c26a5f`; council-loop master `444eeba`, `adb8f5f`. Undo: revert them.

## Review
Reviewer: OpenAI `gpt-6-astra`. The reviewed diff, `1aae281`, was written by Claude Opus. It found three defects, all fixed. The reviewer has not re-read the fixes; the tests cover them.
- F1: `login` could open the vault after the username field vanished.
- F2: `login` reported success when the relay had filled nothing.
- F3: the error could print a password held in the page URL.

Lord Vinta's cap lift was applied to this card only. The 1-hour outage cooldown was also skipped, because OpenAI had answered a live probe.

## Checks
- `node deploy/browser-relay-client/verify-client.js`: 51/51. The F1 and F2 tests fail when their fix is removed.
- DuckDuckGo `textarea[name=q]`: filled in 1.7s, read back exactly. `input[name=q]`: exit 7 in 9.9s.
- Reddit `input[name=username]`: filled, read back `relayprobe`. The field is inside a shadow DOM, so a plain `document.querySelector` returns null.

## Left
- QJW9K28: stops the Kick jobs navigating the shared tab, and adds the relay's own 10s limit. Until it ships, a visible but disabled field can still take 30s.
- `vintbrowse login` with a real password has not been run.
