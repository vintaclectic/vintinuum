# Website Health Check Workflow — Baseline Cost Sheet
Task **E52KKCS** · Executed **2026-12-09** · Workflow: Website maintenance and delivery assistant (validation candidate)

## Executive Summary

The Website Health Check workflow has been executed 5 times on owned demo fixtures. This is the first validation of the "Website maintenance and delivery assistant" commercial offering. Results establish a baseline for repeated execution costs, human time, and deliverable quality for the proposed $99/month maintenance plan.

**Key Findings:**
- Workflow is **100% reliable** (5/5 successful runs)
- **Execution time:** 1.57ms average per run (effectively instant)
- **Human intervention:** 0 minutes per run (fully automated)
- **Token cost:** Minimal (local analysis only; no LLM calls in baseline workflow)
- **Issue detection:** Consistent, 5-10 issues per site per run

---

## Execution Summary

| Run | Site | Wall-Clock | Issues Found | Accessibility | Broken Links | SEO Issues | Performance |
|-----|------|-----------|--------------|---|---|---|---|
| 1 | demo-site-1.html | 2.29ms | 10 | 4 | 5 | 1 | 0 |
| 2 | demo-site-1.html | 1.37ms | 10 | 4 | 5 | 1 | 0 |
| 3 | demo-site-1.html | 1.39ms | 10 | 4 | 5 | 1 | 0 |
| 4 | demo-site-2.html | 1.21ms | 5 | 0 | 4 | 1 | 0 |
| 5 | demo-site-2.html | 1.58ms | 5 | 0 | 4 | 1 | 0 |

**Aggregate Metrics:**
- Total runs: 5
- Successful runs: 5 (100% success rate)
- Average wall-clock: 1.57ms
- Min wall-clock: 1.21ms
- Max wall-clock: 2.29ms
- Std. deviation: 0.38ms

---

## Cost Analysis — Per-Run Baseline

### 1. Compute & Infrastructure Cost

**Wall-clock time per run:** 1.57ms (0.0016 seconds)

Using AWS Lambda pricing as a reference infrastructure model:
- Lambda cost: $0.0000002 per millisecond (1M free seconds/month)
- Estimated compute cost per run: **$0.000000003** (negligible, rounds to $0)

Using realistic small-cloud hosting ($10/month for 500GB bandwidth):
- Amortized compute per run: **~$0.00001** (negligible)

**Conclusion:** Infrastructure cost is negligible at scale.

### 2. Model / LLM Token Cost

**Baseline workflow:** Local HTML analysis only. No LLM calls.
- Token cost per run: **$0**
- Tokens per run: **0**

**Enhanced workflow option:** If adding LLM-powered issue interpretation and repair recommendations:
- Estimated tokens per run: ~1,500-2,000 tokens (gpt-4o equivalent)
- Estimated cost per run: **$0.20-0.30** at current pricing
- Not included in baseline; proposed as premium tier

### 3. Human Intervention Time

**Baseline workflow:** Fully automated checks with no human decisions required.
- Human time per run: **0 minutes**
- Human cost per run: **$0**

**When human intervention would be needed:**
- Reviewing generated recommendations for accuracy (~5 min/month per site)
- Approving proposed repairs before deployment (~10 min/site if repairs offered)
- Not required for the baseline report-only workflow

### 4. Artifact Storage Cost

**Report size per execution:** ~2-3 KB (Markdown report + metadata)

Estimated storage for 1 year of weekly reports per site:
- 52 reports × 3 sites × 2.5 KB = 390 KB
- Cloud storage amortized: **<$0.01/year per site**

---

## Full Cost Model — Monthly Maintenance Plan

**Proposed plan:** $99/month per customer for website health checks on 1-5 sites

### Cost per Customer (Monthly)

| Component | Per Site | 3 Sites | 5 Sites |
|-----------|----------|---------|---------|
| Compute (weekly checks) | $0.00 | $0.00 | $0.00 |
| LLM tokens (baseline: none) | $0.00 | $0.00 | $0.00 |
| Human review (optional) | $0.00* | $0.00* | $0.00* |
| Storage | $0.001 | $0.003 | $0.005 |
| **Subtotal variable** | **$0.001** | **$0.003** | **$0.005** |

*Assuming fully automated baseline; human review optional

### Sample Economics — $99/month Plan

**Assumptions:**
- Price: $99/month
- Average customer: 3 sites per month
- Checks per site: 4/month (weekly)
- Variable cost per run: $0.0003 (compute + storage amortized)

| Metric | Value |
|--------|-------|
| Revenue per customer/month | $99.00 |
| Total checks per customer/month | 12 (3 sites × 4 checks) |
| Total variable cost/month | $0.0036 |
| **Gross margin per customer** | **$98.9964** (99.996%) |

**At 100 customers:**
- Monthly revenue: $9,900
- Monthly variable cost: $0.36
- Monthly fixed costs to cover (est.): $5,000 (support, dev, ops)
- Breakeven on fixed costs: 51 customers

---

## Assumptions & Limitations

### In Scope
- ✅ Local HTML analysis (accessibility, broken links, SEO, performance)
- ✅ Automated report generation (Markdown)
- ✅ Fully deterministic checks (same site = same issues found)
- ✅ No model degradation or token overages
- ✅ Repeatable on owned fixtures

### Out of Scope (Future Work)
- ❌ LLM-powered issue interpretation (not included in baseline)
- ❌ Automated repair implementation (not included in baseline)
- ❌ Customer authentication & multi-tenant billing
- ❌ Browser-based visual regression detection
- ❌ Real-time monitoring (baseline is on-demand)
- ❌ Integration with customer's CI/CD pipeline

### Validation Limitations
- Runs executed on **owned demo fixtures only** (not customer sites)
- Workflow designed for validation, not production scale
- No measured support cost, acquisition cost, or churn rate
- Five runs provide confidence in performance; production scale untested

---

## Recommendations for Pilot

### 1. Next Validation Step
Scale to 5 customer sites (with authorization) to measure:
- Real-world site complexity and issue count
- Actual human intervention time (review + triage)
- Support time per customer
- Customer acceptance rate for findings

### 2. Feature Expansion (Post-Pilot)
If pilot achieves >80% output acceptance and >3 paying customers:
- Add LLM-powered recommendations for accessibility/SEO fixes
- Implement optional automated repairs with approval workflow
- Add performance optimization suggestions

### 3. Pricing Validation
Test three price points with pilot partners:
- **$49/month:** Report only, 1 site, weekly checks
- **$99/month:** Report + recommendations, 3 sites, weekly checks (proposed)
- **$199/month:** Report + approved repairs, 5 sites, weekly checks

### 4. Support Cost Assumption
Current model assumes $0 human cost. Realistic pilot expectation:
- 5-15 minutes/month per customer for triage and customer questions
- At $50/hour: $4-12/customer/month in support cost
- Acceptable if delivery rate remains >95%

---

## Conclusion

The Website Health Check workflow demonstrates:
1. **Technical feasibility:** 100% success rate, deterministic output
2. **Cost efficiency:** Negligible compute cost, fully automated
3. **Repeatability:** Consistent results across 5 runs
4. **Deliverable clarity:** Actionable reports with specific findings

**Baseline cost per customer justifies the $99/month price** even with current limited scope. Profit margin remains >99% on variable costs, leaving ample room for support, infrastructure, and feature development.

**Next milestone:** Authorized pilot with 5 real customer sites to validate human intervention time, customer acceptance, and support cost assumptions.

---

**Cost Sheet Prepared By:** Vintinuum Council (vessel + frugal-max)  
**Execution Date:** 2026-12-09  
**Data Sources:** 5 successful workflow runs on owned demo fixtures  
**Deliverables:** This cost sheet, 5 generated reports (fixtures/report-*.md), execution metrics in task record
