# CF6SQ6S · Upgrade sheet measurement

## Baseline and limits

The DirBoard window for 2026-12-15 began at **2026-11-16 00:00 UTC** and ended before **2026-12-16 00:00 UTC**. A read-only query on the production SQLite database reproduced the panel as of the start of this task.

| Event | Historical rows |
|---|---:|
| Sheet opened | 203 |
| Tier selected | 63 |
| Term selected | 13 |
| Payment clicked | 8 |
| Redirect URL returned | 8 |

All 295 rows had NULL `user_id`, and the old payload stored no surface. The checkout metrics handler read a session property the route never resolved. The 63 tier clicks consisted of 35 God lifetime, 27 retired Premium lifetime and 1 God monthly. The current sheet sells only God and starts with Monthly selected. A buyer can pay that price without generating a term-selection event. Guests must sign in before paying and PayPal returns could also generate an open. These historical action totals cannot identify unique checkouts, reconstruct entry intent, or remove past owner and QA traffic.

The eight clicks and eight redirects were split six Stripe and two PayPal. A redirect means the client received a provider URL. Stripe opens hosted card checkout and PayPal opens approval followed by server capture. Production startup logs showed both providers in live mode. The prior receipt ledger was empty. The older lifetime ledger contained one Stripe test-mode receipt dated December 3 and zero live-mode receipts. There is no verified historical paid conversion in either ledger for this window.

Desktop-viewport emulation at 320, 375 and 393 physical CSS pixels measured original payment buttons at 11, 13 and 14 pixels tall. With device-width rendering, the original card button ended at y=940 on 320×568 and y=772 on 375×667. A browser loading the original public bundle, with a local Free account fixture and live pricing, independently measured both buttons at 13 physical pixels on the 375px viewport. Those checks show a concrete barrier before provider handoff. The event history cannot quantify how many prospective buyers it affected.

## Options and decision

| Option | Expected effect |
|---|---|
| Move God terms and payment controls ahead of the Free comparison for signed-in Free members | More eligible people see and can use the existing payment options on phones. |
| Require an explicit tier selection | Creates a clean intent event at the cost of an extra action for the only paid plan. |
| Restore the selected term after sign-in | Could recover interested guests. This requires an auth handoff and a source-specific baseline to judge. |

**DECISION** Move the existing God purchase controls into the initial view for eligible members and measure by exposure. The browser reproduced hidden or too-small controls on phones. Both Stripe and PayPal stay available, with their original prices, terms and provider flows. The Free path and dismissal remain available. **REVERSIBLE VIA** `VITE_CHECKOUT_COMPACT=0` at the next client build, `?checkout-layout=original` for a per-open comparison, or a revert of the implementation commit.

The seven retention checks favor agency and continuity. Free remains available, the price and renewal terms are visible, saved libraries and playlists still carry forward, benefits are described in terms of product use, the God tier remains the only paid upgrade, scarcity remains tied to actual availability, and dismissal is measured alongside payment interest. Use eligible payment-option views per open and first pay clicks per eligible open as leading indicators. Compare early dismissals and payment errors over the same window. Count provider-confirmed live purchases separately.

## Exact queries

The checkout section of `scripts/profit-push-metrics-FK9G3SV.cjs` uses these same definitions and can read old snapshots. It prints the historical and eligible rates on separate rows.

Run inside a read-only production SQLite connection over SSH. The baseline artifacts below are aggregate counts.

```sql
SELECT event, COUNT(*) AS events
FROM checkout_events
WHERE ts >= unixepoch('2026-11-16') * 1000
  AND ts <  unixepoch('2026-12-16') * 1000
GROUP BY event
ORDER BY event;
```

For the next measurement, use the first full UTC day after the live deployment as `start_day`. Replace the value once with that date, then run after the 30-day window has elapsed. The same query can be repeated with the next start day for an equal-length comparison.

```sql
WITH bounds(start_day, end_day) AS (
  SELECT '2026-12-16', date('2026-12-16', '+30 days')
)
SELECT cohort, variant, surface, event, COALESCE(method, '') AS method, COUNT(*) AS events
FROM checkout_events, bounds
WHERE cohort IN ('member', 'guest')
  AND ts >= unixepoch(start_day) * 1000
  AND ts <  unixepoch(end_day) * 1000
GROUP BY cohort, variant, surface, event, method
ORDER BY cohort, variant, surface, event, method;
```

```sql
WITH bounds(start_day, end_day) AS (
  SELECT '2026-12-16', date('2026-12-16', '+30 days')
)
SELECT provider, duration, COUNT(*) AS payment_completed
FROM subscription_payment_receipts, bounds
WHERE checkout_completed = 1
  AND recorded_at >= datetime(start_day)
  AND recorded_at <  datetime(end_day)
GROUP BY provider, duration
ORDER BY provider, duration;
```

Use `member` for conversion. The server verifies the account and excludes owners, internal tiers, known or configured QA accounts, paid accounts and analytics opt-outs from interaction counts. QA tools should use reserved QA email domains or the exact names in `CHECKOUT_QA_USERS`. Guest totals are a separate intent diagnostic and cannot exclude an owner browsing without signing in. Source is a fixed entry-point category. Variant `new` is the opt-back original layout and is self-selected. This is a before-and-after measurement with fixture baselines, so variant counts alone do not establish a causal revenue uplift. A receipt is a provider-confirmed, deduplicated live acquisition payment. Stripe renewals and test payments are excluded.

## Release and verification

`a5ab35662a5a946233c75ea5e1cd350a81ce36ae` went live on app.dirhaven.com on December 15, 2026. The full push gate ran 283 verifiers with zero blocking failures. The deployment script matched the public build commit and entry asset to the VPS and returned HTTP 200 on health. It deferred the dumps-worker restart while a transcode was active.

The checkout browser verifier passed 90/90, including 320, 375, 768, 1280 and 1920px, touch viewport emulation, long strings and stacked launchers. A second browser loaded the actual public bundle with live pricing and a local Free-session fixture. At 375×667, the rollback variant measured both payment targets at 13px. The compact variant measured both at 57px, fully visible with zero dialog scroll. No provider payment attempt was made in that public browser test.

The checkout metrics verifier passed 14/14, including excluded owners and QA accounts, privacy opt-out, duplicate provider events, sandbox exclusion and real-live receipt logic against fixtures. The production database has the new cohort, surface and completion columns. It had zero clean checkout events and zero live confirmed payments at the release check. The historical buyer-only rate cannot be recovered from the old rows. The first clean review uses the post-release queries above, after enough eligible visitors have opened the sheet.
