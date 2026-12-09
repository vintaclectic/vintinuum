# Design-Partner Agreement — Vintinuum Website-Maintenance Pilot (DRAFT)

**Task 3ETEXVG · Stage 6 · prepared 2026-12-09 · owner frugal-max, co-owner vintinuum-vox (copy)**
Executes the APPROVED Stage 5 pilot (JBWN3K5): **Option B ($99/mo, report + recommendations) headline, Option A ($49/mo, report-only) downsell**, run against the §7 success gates.

> **STATUS: DRAFT TEMPLATE — NOT SIGNED, NOT SENT.** This is the text a design partner would agree to *if and when* Vinta authorizes outreach to a specific real person. **Selecting or contacting any partner, stating a live price, and taking any charge remain RESERVED decisions for Lord Vinta.** No partner has been contacted. During the pilot, **billing is deferred/simulated — no card is charged.** Every bracketed `[…]` is a blank Vinta fills at signing time.

---

## 1. Parties & term

This design-partner arrangement is between **Vintinuum** ("we") and **[Partner name / agency]** ("you"), for a **4-week validation pilot** beginning **[start date]**. It is a pilot, not a subscription: either side may end it at any time, for any reason, with no fee.

## 2. What the pilot is

We run an automated **website-maintenance health check** on a bounded list of sites you authorize, on a **weekly cadence**, and deliver a client-ready evidence report each week. You use the output in your real maintenance work and tell us, honestly, what was useful and what was not. The pilot exists to learn whether this service is worth paying for — your candid feedback (including "no") is the whole point.

## 3. Price during the pilot — **$0, no charge taken**

- **You are not charged anything during the 4-week pilot.** Billing is **deferred/simulated**: in weeks 3–4 we will state a test price and ask whether you *would* pay it, but **no money moves** and no payment method is collected to charge.
- The prices under discussion are the APPROVED pilot options: **Option B — $99/month (report + recommendations, up to 3 sites)** as the primary, and **Option A — $49/month (report only, 1 site)** as the lighter alternative. These are test prices, not a bill.
- Any real, recurring charge after the pilot is a **separate written agreement** you would have to opt into explicitly. Nothing here authorizes a charge.

## 4. Scope — included vs. excluded

*(This section is the pilot-packet §4 scope, verbatim, so what you get is unambiguous.)*

**Included (every tier):** weekly automated health check (accessibility, broken-link, SEO-meta, performance-heuristic passes); a reproducible Markdown evidence report per site; issue list with location and severity; deterministic re-run (same site → same findings). **Option B adds** LLM-written recommendations per issue. **Option C adds** repair *candidates* as reviewed diffs/PRs — **never auto-applied; approval required before any change.**

**Explicitly excluded (all tiers):** automatic deployment of any change without approval; real-time/continuous monitoring (cadence is scheduled weekly); visual regression / pixel diffing; penetration testing or security auditing; CI/CD pipeline integration; content writing or design; uptime/SLA guarantees; work on sites or stacks outside §5; unlimited sites or unlimited repairs (hard per-tier caps); any work requiring credentials beyond the scoped read (and, for C, scoped write) access the partner explicitly grants.

**Review requirement:** findings are proposals; the partner reviews before acting. Vintinuum labels confidence and never claims a repair is "deployed/live" on a customer site without the partner's own confirmation (per the report's result contract).

> **Pilot note:** the pilot runs **Option B (and A as downsell) only.** Option C (approved repairs with write access) is **deferred** — no repair candidates and **no write access** are part of this pilot. The C language above is included for completeness of scope, not as a pilot deliverable.

## 5. Sites, stacks & access

- You list the specific sites in scope (**up to 3 for Option B, 1 for Option A**) in Appendix A. We check only those.
- We check **rendered HTML served over HTTP** (static sites, static-site generators, WordPress/CMS front-ends, hosted-builder published pages — read-only). We confirm each site against the supported-stacks list during onboarding.
- **Access is read-only for the pilot.** We never need, ask for, or use write credentials. (Write access would only ever arise under a future Option C, which this pilot does not run.)

## 6. Your data stays yours

- Reports and findings about your sites are **yours and private.** We do not publish them, resell them, or share customer names or private source outside the pilot workspace.
- We keep only what the pilot measures (acceptance, support time, usage, your stated willingness-to-pay). You can ask us to delete your pilot data at the end; we will.
- Aggregate, anonymized learnings (e.g. "3 of 5 partners accepted ≥80% of outputs") may inform our product decisions; nothing identifying you is used without your okay.

## 7. What we each do

- **We** run the weekly check, deliver the report (+recommendations for B), answer your questions, and track the pilot honestly.
- **You** review each report, use what's useful in your real work, and give us straight feedback — including whether you'd pay, and if not, why not.
- **Neither of us** is obligated beyond the 4 weeks. No auto-renewal, no lock-in, no charge.

## 8. Honest-results promise

We will not overstate findings or claim a fix is live on your site without your own confirmation. We label how confident we are in every recommendation. If the tool is wrong, we want to hear it — a pilot that surfaces problems is doing its job.

## 9. Ending the pilot

Either side can end this at any time by saying so. On the end date (or early exit), the pilot stops, your data is deleted on request, and — because no charge was ever taken — there is nothing to refund or cancel.

---

### Appendix A — sites in scope *(filled at signing)*
| # | Site URL | Stack | Tier (A/B) |
|---|---|---|---|
| 1 | [ … ] | [ … ] | [ … ] |
| 2 | [ … ] | [ … ] | [ … ] |
| 3 | [ … ] | [ … ] | [ … ] |

### Signatures *(blank until Vinta authorizes a real partner)*
- Vintinuum: __________________________  date: __________
- Partner: _____________________________  date: __________

---

*DRAFT — no partner contacted, no price set live, no charge taken. Contact/selection, the live price, and any charge are RESERVED for Lord Vinta. Scope §4 is quoted verbatim from JBWN3K5-pilot-packet.md.*
