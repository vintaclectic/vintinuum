'use strict';
/**
 * pilot/lib/contribution.js — Stage 6 (task 3ETEXVG)
 *
 * The single source of truth for the pilot's unit economics. Reproduces the
 * JBWN3K5 pilot-packet §3 contribution model EXACTLY so the billing harness and
 * the 4-week tracker evaluate gate #3 against the same arithmetic Vinta approved.
 *
 * Costing assumptions (packet §3, all labelled there):
 *   - Support labor: $50/hr = $0.8333…/min  (the one UNMEASURED driver)
 *   - Payment processing: Stripe-style 2.9% + $0.30, plus a 1% refund reserve
 *   - Infra per account: ~$0.01 (MEASURED negligible; $0.02 for the 5-site tier)
 *   - Model/tool cost per account per month: ESTIMATE from E52KKCS
 *       A = $0.00 (0 tokens MEASURED on the baseline report-only workflow)
 *       B = ~$4.00 (12 weekly runs × ~$0.30 interpretation)
 *       C = ~$14.00 (20 runs + ~10 repair drafts)   [C deferred past pilot]
 *
 * NOTHING in this module charges money or talks to a payment provider. It is pure
 * arithmetic over inputs — fully reversible, zero side effects.
 */

const HOURLY_SUPPORT_RATE = 50;            // $/hr (packet §3)
const SUPPORT_COST_PER_MIN = HOURLY_SUPPORT_RATE / 60; // $0.8333…/min
const PAYMENT_PCT = 0.029;                 // Stripe-style
const PAYMENT_FIXED = 0.30;                // per charge
const REFUND_RESERVE_PCT = 0.01;           // 1% reserve
const GATE_MIN_CONTRIBUTION_PCT = 0.60;    // packet §7 gate #3

/**
 * The three offer options exactly as the packet §2/§3 define them.
 * Option B ($99) is the APPROVED pilot headline; Option A ($49) the APPROVED
 * downsell. Option C is included for completeness but is DEFERRED past this pilot.
 */
const OPTIONS = {
  A: { id: 'A', label: 'Report Only',            price: 49,  sites: 1, modelCost: 0.00,  infra: 0.01, approved: 'downsell' },
  B: { id: 'B', label: 'Report + Recommendations', price: 99,  sites: 3, modelCost: 4.00,  infra: 0.01, approved: 'headline' },
  C: { id: 'C', label: 'Report + Approved Repairs', price: 199, sites: 5, modelCost: 14.00, infra: 0.02, approved: 'deferred' },
};

function round2(n) { return Math.round(n * 100) / 100; }

/**
 * Payment + refund reserve for a given monthly price (packet §3).
 * = 2.9% + $0.30 + 1% reserve
 */
function paymentCost(price) {
  return (PAYMENT_PCT + REFUND_RESERVE_PCT) * price + PAYMENT_FIXED;
}

/**
 * Compute the full contribution line for one account.
 * @param {string} optionId  'A' | 'B' | 'C'
 * @param {number} supportMinutes  measured (or scenario) human minutes/account/month
 * @returns {{option, price, revenue, modelCost, infra, payment, support, contribution, contributionPct, meetsGate}}
 */
function computeContribution(optionId, supportMinutes) {
  const opt = OPTIONS[optionId];
  if (!opt) throw new Error(`unknown option '${optionId}' (expected A|B|C)`);
  if (typeof supportMinutes !== 'number' || supportMinutes < 0 || !isFinite(supportMinutes)) {
    throw new Error(`supportMinutes must be a finite number >= 0 (got ${supportMinutes})`);
  }
  const revenue = opt.price;
  const modelCost = opt.modelCost;
  const infra = opt.infra;
  const payment = paymentCost(revenue);
  const support = SUPPORT_COST_PER_MIN * supportMinutes;
  const contribution = revenue - modelCost - infra - payment - support;
  const contributionPct = contribution / revenue;
  return {
    option: opt.id,
    label: opt.label,
    price: revenue,
    revenue: round2(revenue),
    modelCost: round2(modelCost),
    infra: round2(infra),
    payment: round2(payment),
    support: round2(support),
    supportMinutes,
    contribution: round2(contribution),
    contributionPct: Math.round(contributionPct * 1000) / 1000, // 3dp
    meetsGate: contributionPct >= GATE_MIN_CONTRIBUTION_PCT,
  };
}

/**
 * The maximum support minutes/account/month at which an option still clears the
 * ≥60% contribution gate. Above this, gate #3 fails for that option.
 * Solve: revenue - model - infra - payment - rate*m >= 0.60*revenue
 */
function breakEvenSupportMinutes(optionId) {
  const opt = OPTIONS[optionId];
  if (!opt) throw new Error(`unknown option '${optionId}'`);
  const revenue = opt.price;
  const fixed = opt.modelCost + opt.infra + paymentCost(revenue);
  const allowance = revenue - (GATE_MIN_CONTRIBUTION_PCT * revenue) - fixed;
  return Math.max(0, Math.round((allowance / SUPPORT_COST_PER_MIN) * 10) / 10);
}

module.exports = {
  OPTIONS,
  SUPPORT_COST_PER_MIN,
  GATE_MIN_CONTRIBUTION_PCT,
  paymentCost,
  computeContribution,
  breakEvenSupportMinutes,
  round2,
};
