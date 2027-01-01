#!/usr/bin/env node
'use strict';
/**
 * pilot/billing-harness.js — Stage 6 (task 3ETEXVG)
 *
 * DEFERRED / SIMULATED billing for the 4-week website-maintenance pilot.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │  RESERVED DECISION — NO REAL CHARGE IS EVER TAKEN BY THIS HARNESS.          │
 * │  Taking a live payment is approve-first for Lord Vinta (real-money spend).  │
 * │  This module measures paid *intent* only. It imports no payment SDK, opens  │
 * │  no network socket, and holds no credential. Every "charge" is a deferred   │
 * │  authorization record with status NOT_CHARGED. Flipping it to live requires │
 * │  BOTH an env approval token AND code change — see assertChargesAllowed().   │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * What it does (all reversible, local JSON ledger):
 *   - record a partner's stated willingness-to-pay at a tested tier/price (week 3/4)
 *   - compute what the contribution WOULD be at that price and the measured support
 *   - emit a deferred-billing authorization (status: NOT_CHARGED, chargeable_after)
 *   - total paid-intent and projected contribution across the cohort for gate #3
 *
 * Usage:
 *   node pilot/billing-harness.js intent --partner P1 --option B --support 20
 *   node pilot/billing-harness.js summary
 *   node pilot/billing-harness.js ledger
 */

const fs = require('fs');
const path = require('path');
const { OPTIONS, computeContribution, breakEvenSupportMinutes } = require('./lib/contribution');

const ledgerPath = () => path.join(process.env.PILOT_STATE_DIR || path.join(__dirname, 'state'), 'billing-ledger.json');

// ── HARD SAFETY GATE ────────────────────────────────────────────────────────
// Real charges are DISABLED. The pilot measures intent; money is a separate,
// later, Vinta-only approval. Both conditions must hold to ever charge for real,
// and even then this harness refuses — it has no payment integration by design.
const REAL_CHARGES_ENABLED = false;
function assertNoRealCharge(context) {
  const approvalToken = process.env.VINTA_LIVE_BILLING_APPROVAL || '';
  if (REAL_CHARGES_ENABLED || approvalToken) {
    throw new Error(
      `[billing-harness] REFUSED: a live charge was attempted (${context}). ` +
      `Taking real money is a RESERVED decision for Lord Vinta and this pilot ` +
      `harness has no payment integration. Pilot billing is deferred/simulated only.`
    );
  }
}

function loadLedger() {
  try {
    return JSON.parse(fs.readFileSync(ledgerPath(), 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    return { mode: 'DEFERRED_SIMULATED', real_charges_taken: 0, events: [] };
  }
}

function saveLedger(ledger) {
  fs.mkdirSync(path.dirname(ledgerPath()), { recursive: true });
  fs.writeFileSync(ledgerPath(), JSON.stringify(ledger, null, 2) + '\n', { mode: 0o600 });
}

/**
 * Record a partner's paid intent + emit a DEFERRED (uncharged) authorization.
 * This never moves money. `status` is always NOT_CHARGED.
 */
function recordIntent({ partner, option, supportMinutes, willingToPay = true, note = '' }) {
  assertNoRealCharge(`recordIntent(${partner})`);
  if (!OPTIONS[option]) throw new Error(`unknown option '${option}' (A|B|C)`);
  const econ = computeContribution(option, supportMinutes);
  const event = {
    type: 'DEFERRED_BILLING_AUTHORIZATION',
    status: 'NOT_CHARGED',           // invariant for the whole pilot
    charged_amount_usd: 0,           // invariant: zero dollars move
    partner,
    option,
    tier_label: econ.label,
    stated_price_usd: econ.price,
    willing_to_pay: !!willingToPay,
    measured_support_minutes: supportMinutes,
    projected_contribution_usd: econ.contribution,
    projected_contribution_pct: econ.contributionPct,
    meets_contribution_gate: econ.meetsGate,
    chargeable_after: 'RESERVED: separate Vinta approval required post-pilot',
    recorded_at: new Date().toISOString(),
    note,
  };
  const ledger = loadLedger();
  ledger.events = ledger.events.filter(e => e.partner !== partner); // a changed answer replaces the first one
  ledger.events.push(event);
  saveLedger(ledger);
  return event;
}

/** They changed their answer to no. */
function clearIntent(partner) {
  const ledger = loadLedger();
  ledger.events = ledger.events.filter(e => e.partner !== partner);
  saveLedger(ledger);
}

/**
 * Cohort summary: paid intent, projected monthly contribution, and the gate-3
 * read (how many paying partners land a tier that clears ≥60% contribution at
 * their measured support).
 */
function summarize() {
  const ledger = loadLedger();
  const intents = ledger.events.filter(e => e.type === 'DEFERRED_BILLING_AUTHORIZATION');
  const paying = intents.filter(e => e.willing_to_pay);
  const clearingGate = paying.filter(e => e.meets_contribution_gate);
  const projectedMRR = paying.reduce((s, e) => s + e.stated_price_usd, 0);
  const projectedContribution = paying.reduce((s, e) => s + e.projected_contribution_usd, 0);
  return {
    mode: ledger.mode,
    real_charges_taken: ledger.real_charges_taken,       // must stay 0
    total_intents: intents.length,
    willing_to_pay: paying.length,
    paying_and_clearing_60pct_contribution: clearingGate.length,
    projected_monthly_revenue_usd: Math.round(projectedMRR * 100) / 100,
    projected_monthly_contribution_usd: Math.round(projectedContribution * 100) / 100,
    by_tier: ['A', 'B', 'C'].reduce((m, id) => {
      m[id] = paying.filter(e => e.option === id).length; return m;
    }, {}),
  };
}

// ── CLI ───────────────────────────────────────────────────────────────────
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { out[argv[i].slice(2)] = argv[i + 1]; i++; }
  }
  return out;
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const a = parseArgs(rest);
  if (cmd === 'intent') {
    const ev = recordIntent({
      partner: a.partner || 'UNKNOWN',
      option: (a.option || 'B').toUpperCase(),
      supportMinutes: Number(a.support),
      willingToPay: a['no-pay'] ? false : true,
      note: a.note || '',
    });
    console.log(JSON.stringify(ev, null, 2));
  } else if (cmd === 'summary') {
    console.log(JSON.stringify(summarize(), null, 2));
  } else if (cmd === 'ledger') {
    console.log(JSON.stringify(loadLedger(), null, 2));
  } else if (cmd === 'breakeven') {
    console.log(JSON.stringify({
      A: breakEvenSupportMinutes('A'),
      B: breakEvenSupportMinutes('B'),
      C: breakEvenSupportMinutes('C'),
      units: 'max support minutes/account/month that still clears the 60% gate',
    }, null, 2));
  } else {
    console.log('usage: billing-harness.js <intent|summary|ledger|breakeven> [--partner P --option B --support 20 [--no-pay] [--note "..."]]');
    console.log('NOTE: deferred/simulated only — NO real charge is ever taken (RESERVED for Vinta).');
  }
}

if (require.main === module) main();

module.exports = { recordIntent, clearIntent, summarize, loadLedger, assertNoRealCharge, get LEDGER_PATH() { return ledgerPath(); }, REAL_CHARGES_ENABLED };
