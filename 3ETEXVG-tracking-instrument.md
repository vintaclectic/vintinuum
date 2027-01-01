# 4-Week Tracking Instrument + Deferred-Billing Harness — Runbook

**Task 3ETEXVG · Stage 6 · 2026-12-09 · owner frugal-max**
Executes the APPROVED pilot (JBWN3K5): **Option B $99/mo headline, Option A $49/mo downsell**, measured against pilot-packet §7 gates. **All reversible.** No partner contacted, no live price set, no charge taken.

> **What this is:** the working instruments that run *if and when* Vinta authorizes outreach. They record pilot measurements and simulate billing locally. **They contact no one and charge nothing** — partner contact, the live price, and any charge are RESERVED for Lord Vinta.

> **Since 28RRHKB (2026-12-31) use `pilot/trial/trial.js` to run the trial.** It does steps 4 to 11 below and feeds this tracker and billing record, which still hold the gates. See `pilot/trial/README.md`. The commands below still work on their own; set `PILOT_STATE_DIR` to a folder outside this public repo before using them with a real partner.

---

## Files in the kit

| File | What it does | Side effects |
|---|---|---|
| `pilot/lib/contribution.js` | Single source of truth for unit economics; reproduces pilot-packet §3 exactly | none (pure) |
| `pilot/billing-harness.js` | **Deferred/simulated** billing — records paid *intent*, projects contribution, **never charges** | writes `pilot/state/billing-ledger.json` |
| `pilot/tracking-instrument.js` | Records §6 weekly metrics per partner; evaluates §7 gates + PASS/PARTIAL/FAIL branch | writes `pilot/state/pilot-tracking.json` |
| `pilot/verify-pilot-kit.js` | Verifier — reproduces §3 figures, negative controls on the no-charge guard and the gates | none (uses synthetic state) |
| `3ETEXVG-partner-agreement.md` | DRAFT design-partner agreement, §4 scope verbatim | none |
| `3ETEXVG-outreach-templates.md` | DRAFT recruitment copy — DO NOT SEND | none |

**Hard safety invariant:** `billing-harness.js` imports no payment SDK and opens no network socket. A live charge throws (`assertNoRealCharge`). `real_charges_taken` in the ledger must stay `0` for the entire pilot.

---

## The §7 success gates (pre-committed — do not tune after the pilot)

PRIMARY GATE — **PASS only if ALL three hold:**
1. **Repeat use:** ≥ 3 of 5 partners used it in ≥ 3 of the 4 weeks.
2. **Acceptance:** partners accept ≥ 80% of scoped outputs without substantial repair (averaged across partners).
3. **Contribution:** paying partners choose a price leaving ≥ 60% contribution at *measured* support.

**Break-even support** (computed, `billing-harness.js breakeven`): Option A holds 60% up to **~20.8 min/account/month**; Option B up to **~37.7 min**. Above that, gate 3 fails for that tier.

**Pre-committed branches:**
- **PASS** → recommend a bounded authorized paid launch of the winning tier (still a SEPARATE Vinta approval).
- **PARTIAL** (usage+acceptance there, price/recs rejected) → sell report-only tier (A) first; keep recs/repairs as reviewed proposals; do NOT widen.
- **FAIL** (no one pays after a well-run pilot) → stop widening, test a different narrow job; a failed pricing hypothesis must NOT trigger an app rewrite.

---

## Step-by-step: running the 4-week protocol (after Vinta authorizes outreach)

**Pre-flight (before any partner touches anything):**
1. Instrument + meter the Option-B (enhanced) workflow on the OWNED fixtures once to convert the model-cost ESTIMATE (~$4/mo) into a MEASURED number. Fixtures: `fixtures/demo-site-*.html`; engine: `scripts/run-site-health-workflow.js`.
2. Confirm each partner's stack against pilot-packet §5 (rendered HTML over HTTP).
3. Agree the scoped offer (headline B/$99, downsell A/$49) and the bounded site list in the partner agreement Appendix A.

**Week 0 — baseline (shadow their current process, no selling):**
4. `node pilot/tracking-instrument.js init --partner P1 --stack "Hugo static site"`
5. `node pilot/tracking-instrument.js baseline --partner P1 --minutes 45 --tools "manual + Lighthouse" --pain "weekly report takes ~45min"`

**Weeks 1–4 — one call per partner per week:**
6. Run the scoped weekly workflow on the partner's authorized sites, deliver the report (+recs for B).
7. Log the week's measurements:
   `node pilot/tracking-instrument.js week --partner P1 --n 1 --used 1 --delivered 6 --accepted 5 --support 20 --ttfa 35`
   - `--used 1/0` did they return and use it this week
   - `--delivered` / `--accepted` scoped outputs delivered vs. accepted without substantial repair
   - `--support` human intervention minutes this cycle
   - `--ttfa` time to first accepted result (minutes), week 1 especially
8. Week 3: hold the **stated-price** conversation (outreach Template 5) — state $99 (B) / $49 (A), **take no charge, collect no card.**
9. Week 4: exit interview (Template 6), then record the decision + the deferred intent:
   `node pilot/tracking-instrument.js decide --partner P1 --option B --support 20 --pay 1 --reason ""`
   `node pilot/billing-harness.js intent --partner P1 --option B --support 20`
   - `billing-harness intent` writes a `DEFERRED_BILLING_AUTHORIZATION` with `status: NOT_CHARGED, charged_amount_usd: 0`.

**Evaluate (after week 4, all 5 partners logged):**
10. `node pilot/tracking-instrument.js evaluate` → prints per-partner metrics, each gate's pass/fail with its threshold, and the pre-committed branch (PASS/PARTIAL/FAIL) + action.
11. `node pilot/billing-harness.js summary` → cohort paid intent, projected MRR/contribution, and `real_charges_taken` (must be `0`).

**If PASS:** the recommendation is a bounded authorized paid launch — which is a NEW reserved decision for Vinta (real money). Do not charge on the strength of the pilot alone.

---

## Verify the kit

```
node pilot/verify-pilot-kit.js
```
Proves the §3 figures are reproduced exactly, the billing harness refuses any real charge (negative control: a live-approval token makes the guard throw), and the tracker returns PASS/PARTIAL/FAIL correctly on synthetic cohorts (negative controls: crushing support fails gate 3; 50% acceptance fails gate 2; no payers → FAIL).

---

## What remains RESERVED for Lord Vinta (not done here, by design)

1. **Selecting / contacting any real partner** — no recipient chosen, nothing sent.
2. **Stating a live price to a real person** — the price conversation script exists but is unsent.
3. **Taking any real charge** — billing is deferred/simulated; `real_charges_taken` stays 0.
4. **Authorizing a paid launch on PASS** — a separate real-money approval even after a passing pilot.

---

*All deliverables reversible (git). No outreach performed, no live price set, no charge made.*
