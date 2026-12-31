# Mercatus post-open Robinhood check

Checked the live brain-srv `~/logs/trading/orders.jsonl` from `2026-12-31T14:30:00Z`, restricting records to `assetClass=equity`.

- `order_executed`: 3 equity rows, all SELL exits; no equity BUY execution showing a Robinhood fill.
- `order_failed`: 0 equity rows after the cutoff.
- `order_precheck_refused`: 0 equity rows after the cutoff.
- Parsed post-cutoff BUY `merit_verdict` rows: 96 `trend_follow`, 0 with `wouldExecute=true`, and 0 `mean_reversion` rows.

Conclusion: no refusal reason exists to quote. Under the `2026-12-31T11:38Z` rule, real-money BUYs require a stock `mean_reversion` verdict with `wouldExecute=true`; none appeared in this session, so the absence of a stock BUY fill is expected policy behavior, not a broker refusal.
