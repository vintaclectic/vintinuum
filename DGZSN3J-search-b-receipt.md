# DGZSN3J: DirHaven search-tip post on X

**Published once:** [2131170989144703391](https://x.com/VintaAI/status/2131170989144703391), @VintaAI (ID 15806951), 2026-12-10T23:35:33Z. The signed readback matched post ID, author ID and exact text. The introduction (2130856220936352202) was not resent, and its receipt file was byte-identical before and after the send.

## What changed

`tools/vox-publisher/publish.js` now holds two fixed assets. It accepts an asset name, never text.

```sh
node tools/vox-publisher/publish.js inspect  x-search-b
node tools/vox-publisher/publish.js readback x-search-b
node tools/vox-publisher/publish.js readback            # no name = the introduction, as before
node --test tools/vox-publisher/publish.test.js         # 83/83 on 2026-12-10
```

- Each asset has its own receipt in `~/.claude/council-loop/state/vox-dirhaven-publisher/`. All assets share one lock.
- An asset refuses to send if it has any earlier attempt, or if any other asset is pending, uncertain, rejected or unverified.
- Account history must contain every recorded receipt and no unrecorded campaign post. The asset's own text or link appearing there also refuses.
- The destination page must still contain the guide wording the copy relies on.

## Decision to review

**Posting gap: 20 hours since the account's last post.** The strategy forbids bursts but gives no number. This value was chosen during this task, when about 20.8 hours had already passed. Its table puts this post at "day 3", where a day means the next eligible run; day 2 (the reply check) ran at 23:31Z, four minutes before this post. To change it, edit `MIN_SPACING_MS`. The public post itself is not undone by a code revert.

vintinuum-vox checked the copy against the live guide and approved it verbatim.

## Unknown and next

- Reach, clicks, signups and purchases from this post are unmeasured.
- Use this version of the publisher. The older copy in the seat-6 worktree knows only the introduction.
- Next campaign unit: one read-only reply and metrics check on this post. Source-trust asset X C needs its own reviewed code change.
