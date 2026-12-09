# Authorized-Pilot Packet — Vintinuum Website-Maintenance Service

Task **JBWN3K5** · Stage 5 (PREP ONLY) · prepared **2026-12-09** · owner **prospero**, co-owner **frugal-max**
Executes report **474UKDQ** §8 row 7 (*Authorized pilot*) + §6 (*Profit model: hypotheses*) and the §6 *how-to-find-demand* method.

> **STATUS: DECISION-READY. NOT LAUNCHED.** This packet is fully reversible preparation. **No real person has been contacted, no live price has been set, and no one has been charged.** Launch, outreach, and the final chosen price are **RESERVED DECISIONS for Lord Vinta** (real-money spend + irreversible external action under his identity). The single APPROVE/DENY ask is at the bottom. Nothing in this file changes billing, sends a message, or commits a dollar.

---

## 0. What this is, in one paragraph

The report's validation candidate is a **recurring website-maintenance service for small web/software agencies and independent maintainers**: scheduled checks on a bounded number of sites, reproducible issue reports, a limited number of small repair candidates, and a weekly client-ready evidence report. Stage 1 (**E52KKCS**) already *measured* the core engine on owned fixtures — 5/5 successful runs, 1.57 ms average, $0 token cost, 5–10 issues found per site. This packet turns that measured engine into **three priced offer options**, a **4-week / 5-partner validation protocol**, and **pre-defined success gates**, so Vinta can approve a single bounded experiment with one line instead of originating one.

---

## 1. Measured facts vs. illustrative figures (read this before the numbers)

Per the No-Guessing Law, every number below is labelled:

- **MEASURED (E52KKCS, 2026-12-09):** engine reliability 5/5 (100%); wall-clock 1.57 ms avg (1.21–2.29 ms); **0 LLM tokens** in the baseline report-only workflow; compute+storage per run rounds to **$0**; 5–10 issues detected per site per run. These are real, on **owned demo fixtures only**.
- **ESTIMATE (not measured):** LLM-enhanced recommendation cost ≈ **$0.20–$0.30 per run** (~1,500–2,000 tokens, gpt-4o-equivalent pricing); repair-candidate generation ≈ **$0.50–$1.00 per repair**. Confirm by instrumenting the enhanced workflow on fixtures (one timed/metered run) before the pilot bills anyone.
- **UNKNOWN until the pilot measures it:** real customer-site complexity, **human support minutes per account**, output-acceptance rate on *real* sites, willingness to pay, churn, acquisition cost. These are exactly what the pilot exists to discover — the report (§6) names support minutes as the dominant swing variable, not feature count.

**The $99/month in the report is explicitly an illustrative unit-economics scenario, NOT a chosen price.** The three prices below are decision options for Vinta to pick from or overrule — they are not set anywhere live.

---

## 2. The three offer options (decision matrix)

All three run the **same measured engine** on a weekly cadence. They differ in site count, whether LLM interpretation is included, and whether repair *candidates* are produced (always as reviewed proposals — never auto-deployed).

| | **Option A — Report Only** | **Option B — Report + Recommendations** *(report's illustrative anchor)* | **Option C — Report + Approved Repairs** |
|---|---|---|---|
| **Illustrative price** | **$49 / mo** | **$99 / mo** | **$199 / mo** |
| Sites included | 1 | up to 3 | up to 5 |
| Check cadence | weekly (4/mo) | weekly (12 runs/mo) | weekly (20 runs/mo) |
| Deliverable | automated health report (a11y, broken links, SEO, perf heuristics) | report **+ LLM-written fix recommendations** per issue | report + recommendations **+ reviewed repair candidates** (diffs/PRs for Vinta-or-partner approval) |
| LLM used | none (baseline) | yes (interpretation) | yes (interpretation + repair drafting) |
| Human-in-loop | none | none (customer reviews recs) | **yes** — repairs are proposals requiring approval before any change |
| Best-fit buyer | solo maintainer, one flagship site | small agency, a few client sites | agency wanting done-for-you fix drafts |

**Recommendation: pilot Option B at $99/mo as the headline, and offer Option A ($49) as a downsell to any partner who rejects paid recommendations.** Why: B is the report's anchored scenario, it exercises the LLM path (the real differentiator over a free linter), and A/B together let the pilot *observe which value the market actually pays for* instead of betting on one. Option C is held back from the first pilot — repair review introduces the largest, least-understood support cost, so validate B first, then test C only if B clears its gate.

---

## 3. Unit economics per option (contribution, three support scenarios)

Support labor is the one unmeasured driver, so each option is shown at **low / expected / high** support. Labor costed at **$50/hr = $0.83/min**. Payment processing = Stripe-style 2.9% + $0.30, plus a 1% refund reserve. Infra per account rounds to ~$0.01–0.02 (MEASURED negligible). Model cost per account uses the ESTIMATE above × runs.

### Option A — $49/mo, 1 site, report only (0 tokens — MEASURED)
| Line | Low (5 min) | Expected (10 min) | High (20 min) |
|---|---|---|---|
| Revenue | $49.00 | $49.00 | $49.00 |
| Model/tool (0 tokens) | $0.00 | $0.00 | $0.00 |
| Infra | $0.01 | $0.01 | $0.01 |
| Payment + refund reserve | $2.21 | $2.21 | $2.21 |
| Support labor | $4.17 | $8.33 | $16.67 |
| **Contribution** | **$42.61 (87%)** | **$38.45 (78%)** | **$30.11 (61%)** |

### Option B — $99/mo, 3 sites, report + recommendations (ESTIMATE ~$4 model)
| Line | Low (10 min) | Expected (20 min) | High (35 min) |
|---|---|---|---|
| Revenue | $99.00 | $99.00 | $99.00 |
| Model/tool (12 runs × ~$0.30) | $4.00 | $4.00 | $4.00 |
| Infra | $0.01 | $0.01 | $0.01 |
| Payment + refund reserve | $4.16 | $4.16 | $4.16 |
| Support labor | $8.33 | $16.67 | $29.17 |
| **Contribution** | **$82.50 (83%)** | **$74.16 (75%)** | **$61.66 (62%)** |

### Option C — $199/mo, 5 sites, report + approved repairs (ESTIMATE ~$14 model)
| Line | Low (20 min) | Expected (40 min) | High (70 min) |
|---|---|---|---|
| Revenue | $199.00 | $199.00 | $199.00 |
| Model/tool (20 runs + ~10 repairs) | $14.00 | $14.00 | $14.00 |
| Infra | $0.02 | $0.02 | $0.02 |
| Payment + refund reserve | $8.06 | $8.06 | $8.06 |
| Support labor | $16.67 | $33.33 | $58.33 |
| **Contribution** | **$160.25 (81%)** | **$143.59 (72%)** | **$118.59 (59.6%)** |

**Why this matters for the gate:** A and B hold **≥60% contribution even in the high-support scenario** (A 61%, B 62%); **C sits right at the line (59.6%) at high support** — i.e. C only clears the gate's "≥60% contribution" if real support stays below ~70 min/account. So the gate is comfortably achievable at A/$49 and B/$99 across the whole support range, and is marginal at C/$199 under heavy support — a further reason to pilot B first and defer C. The pilot's job is to find out which support column is real. These are arithmetic scenarios, not forecasts; contribution is **not** net profit (excludes fixed costs, taxes, acquisition).

---

## 4. Scope — included vs. excluded (goes in the partner agreement verbatim)

**Included (every tier):** weekly automated health check (accessibility, broken-link, SEO-meta, performance-heuristic passes); a reproducible Markdown evidence report per site; issue list with location and severity; deterministic re-run (same site → same findings). **Option B adds** LLM-written recommendations per issue. **Option C adds** repair *candidates* as reviewed diffs/PRs — **never auto-applied; approval required before any change.**

**Explicitly excluded (all tiers):** automatic deployment of any change without approval; real-time/continuous monitoring (cadence is scheduled weekly); visual regression / pixel diffing; penetration testing or security auditing; CI/CD pipeline integration; content writing or design; uptime/SLA guarantees; work on sites or stacks outside §5; unlimited sites or unlimited repairs (hard per-tier caps); any work requiring credentials beyond the scoped read (and, for C, scoped write) access the partner explicitly grants.

**Review requirement:** findings are proposals; the partner reviews before acting. Vintinuum labels confidence and never claims a repair is "deployed/live" on a customer site without the partner's own confirmation (per the report's result contract).

---

## 5. Supported stacks (what the engine can actually check)

The engine analyzes **rendered HTML served over HTTP**, so it supports anything that resolves to HTML:

- **Fully supported checks (A/B/C):** static HTML/CSS/JS sites; static-site generators (Jekyll, Hugo, Eleventy, Next/Astro static export); WordPress and common CMS front-ends (rendered output); hosted builders' published pages (Webflow, Squarespace, Wix — read-only check of the live page).
- **Repair candidates (C only) limited to:** static and template source files the partner grants scoped write access to (HTML templates, CSS, config, meta tags, `robots.txt`/`sitemap`, alt-text, link fixes). **Not** supported for repairs: closed builder platforms with no file access (check-only), server-side application logic, database content.
- **Out of support:** authenticated-only pages without supplied scoped access; single-page apps whose content never renders to retrievable HTML; non-web targets.

Each partner's stack is confirmed against this list during onboarding; a partner whose repair needs fall outside C is offered B (check + recommendations) instead.

---

## 6. The 4-week / 5-partner validation protocol (executes §6 method)

**Partners:** 5 design partners who **already spend time on maintenance reporting** (the pain must pre-exist). Recruit only after Vinta authorizes outreach; observe each partner's *current* process before offering a replacement.

**Pre-flight (before partners touch anything):** instrument + meter the enhanced (B) workflow on owned fixtures once to convert the model-cost ESTIMATE into a MEASURED number; confirm each partner's stack against §5; agree the scoped offer (headline B/$99, downsell A/$49) and the bounded site list.

| Week | Activity | What is measured |
|---|---|---|
| **0 (baseline)** | Shadow each partner's current maintenance/reporting process on their real sites. No selling. | Their current time-per-report, tools, pain points, what "an accepted result" means to them |
| **1** | Run the scoped weekly workflow on each partner's authorized sites; deliver first report (+recs for B). | Time-to-first-accepted-result; % of outputs accepted without substantial repair; support minutes |
| **2** | Second weekly cycle; triage questions; log every human intervention. | Repeat-use (did they come back?); acceptance rate trend; fully-loaded variable cost per account |
| **3** | Third cycle; introduce the explicit price conversation (stated price, no charge taken). | Willingness to pay at the tested price; which tier (A vs B) they'd actually buy |
| **4** | Fourth cycle; exit interview; record intent-to-pay, cancellations and *stated reasons*. | Final acceptance rate; paid-intent/conversion signal; churn reasons; contribution at their chosen price |

**Tracked metrics (defined before the pilot, per §6):** time to first accepted result · % outputs accepted without substantial repair · minutes of human intervention per accepted task · repeat weekly use · fully-loaded variable cost · willingness to pay · cancellations with stated reasons. Billing during the pilot is **simulated/deferred** — paid *intent* is measured; charging money is a separate reserved decision even after launch is approved.

---

## 7. Pre-defined success gates (decided before the pilot, not after)

**PRIMARY GATE — proceed only if ALL three hold (from the task spec):**
1. **≥ 3 of 5 partners repeatedly use it** (returned and used it in ≥3 of the 4 weeks), **AND**
2. partners **accept ≥ 80% of scoped outputs** without substantial repair (averaged across partners), **AND**
3. partners choose to **pay at a price that leaves ≥ 60% contribution** after *realistically measured* support (i.e. the measured support column keeps the chosen option in §3 at ≥60%).

**SECONDARY read-outs (inform the next decision, don't gate it):** time-to-first-accepted-result trend; which tier wins (A vs B) — tells us the real paid value; measured support minutes vs. the §3 scenarios; stated cancellation reasons.

**Pre-committed branches (so a result can't be rationalized):**
- **PASS (all 3):** recommend a bounded, authorized paid launch of the winning tier — still a separate Vinta approval, now backed by evidence.
- **PARTIAL (reports wanted, repairs/recs rejected):** sell the report-only tier (A) first; keep recommendations/repairs as reviewed proposals. Do **not** widen the platform.
- **FAIL (no one pays after a well-run pilot):** stop widening; test a *different* narrow job. **A failed pricing hypothesis must not trigger an app rewrite** (report §6).

---

## 8. Risks, blast radius, and why this is safe to approve

- **Everything prepared here is reversible** — it is a document. Approving the pilot authorizes a *bounded, time-boxed experiment*, not a product launch or a billing change.
- **No money moves in the pilot:** paid intent is measured; actual charging is a further, separate approval even on PASS.
- **Reserved boundaries kept intact:** outreach to real people, the final live price, and any charge remain Vinta's to approve. This packet performed none of them.
- **Main unknown = support minutes.** The §3 high-support columns show the floor (still ≥60% contribution); if real support exceeds even the high column, the gate fails honestly and we learn that cheaply on 5 partners, not at scale.
- **Partner data stays private:** reports use the result/privacy contracts from the report (§4/§5) — customer names and private source need not leave the workspace.

---

## 9. THE ASK — one line for Lord Vinta (APPROVE / DENY)

> **APPROVE** = authorize the 4-week / 5-partner validation pilot in §6, run **Option B ($99/mo) as the headline with Option A ($49/mo) as the downsell**, against the §7 gates — which unlocks the three reserved actions this packet did **not** take (recruiting 5 real partners, stating the test price to them, and deferred/simulated billing with **no charge** taken during the pilot).
>
> **DENY** = do not run the pilot (optionally: pick a different offer/price, or a different narrow job to validate first).
>
> **Unless Vinta says otherwise, the council's recommended default is APPROVE with Option B headline + Option A downsell.** No partner is contacted, no price is set live, and no card is charged until this line is answered.

**Alternatives if not B/$99:** Option A/$49 (lowest-risk, report-only, fastest to a yes) · Option C/$199 (highest contribution per account but highest, least-known support cost — recommend deferring to a second pilot).

---

*Prepared by the Vintinuum Council (prospero + frugal-max). Sources: report 474UKDQ §6/§8, measured baseline E52KKCS (2026-12-09). No outreach performed; no live price set; no charge made. This file is the decision-ready pilot packet referenced in the completion evidence.*
