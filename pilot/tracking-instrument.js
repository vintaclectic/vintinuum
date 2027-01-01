#!/usr/bin/env node
'use strict';
/**
 * pilot/tracking-instrument.js — Stage 6 (task 3ETEXVG)
 *
 * The measurement harness for the 4-week / 5-partner validation protocol
 * (pilot-packet §6) that evaluates the pre-defined success gates (§7). Gates and
 * their thresholds are hard-coded BEFORE the pilot so a result cannot be
 * rationalized after the fact (§7 "decided before the pilot, not after").
 *
 * It records only pilot measurements — it contacts no one and charges nothing.
 * Partner contact is RESERVED for Vinta; this file is a local JSON instrument.
 *
 * §6 tracked metrics (per partner, per week):
 *   used · outputs_delivered · outputs_accepted (no substantial repair)
 *   support_minutes · time_to_first_accepted_result_min · willing_to_pay
 *   chosen_option (A|B) · cancellation_reason
 *
 * §7 PRIMARY GATE — PASS only if ALL three hold:
 *   1. >= 3 of 5 partners repeatedly use it (used in >= 3 of the 4 weeks)
 *   2. partners accept >= 80% of scoped outputs (averaged across partners)
 *   3. paying partners choose a price leaving >= 60% contribution at measured support
 *
 * Usage:
 *   node pilot/tracking-instrument.js init --partner P1 --stack "Hugo static"
 *   node pilot/tracking-instrument.js week --partner P1 --n 1 --used 1 \
 *        --delivered 6 --accepted 5 --support 20 --ttfa 35
 *   node pilot/tracking-instrument.js decide --partner P1 --option B --support 20 --pay 1
 *   node pilot/tracking-instrument.js evaluate
 */

const fs = require('fs');
const path = require('path');
const { computeContribution, breakEvenSupportMinutes, GATE_MIN_CONTRIBUTION_PCT } = require('./lib/contribution');

// PILOT_STATE_DIR moves it: real partners' results must stay out of this public repo (28RRHKB).
const statePath = () => path.join(process.env.PILOT_STATE_DIR || path.join(__dirname, 'state'), 'pilot-tracking.json');

// ── Gate thresholds (§7) — pre-committed, do not tune after the pilot ────────
const GATES = {
  COHORT_SIZE: 5,
  REPEAT_USE_MIN_PARTNERS: 3,       // >= 3 of 5
  REPEAT_USE_MIN_WEEKS: 3,          // used in >= 3 of 4 weeks
  ACCEPTANCE_MIN_PCT: 0.80,         // avg >= 80%
  CONTRIBUTION_MIN_PCT: GATE_MIN_CONTRIBUTION_PCT, // 60%
  WEEKS: 4,                         // weeks 1..4 run the workflow (week 0 = shadow baseline)
};

function loadState() {
  try { return JSON.parse(fs.readFileSync(statePath(), 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') throw e; return { pilot: 'website-maintenance', cohort_target: GATES.COHORT_SIZE, partners: {} }; }
}
function saveState(s) {
  fs.mkdirSync(path.dirname(statePath()), { recursive: true });
  fs.writeFileSync(statePath(), JSON.stringify(s, null, 2) + '\n', { mode: 0o600 });
}

function initPartner({ partner, stack = '', note = '' }) {
  const s = loadState();
  if (!s.partners[partner]) {
    s.partners[partner] = {
      partner, stack, note,
      baseline: null,            // week-0 shadow of their CURRENT process
      weeks: {},                 // { 1: {...}, 2: {...}, 3: {...}, 4: {...} }
      decision: null,            // { chosen_option, support_minutes, willing_to_pay, cancellation_reason }
      created_at: new Date().toISOString(),
    };
    saveState(s);
  }
  return s.partners[partner];
}

/** Record week-0 baseline (shadow their current maintenance/reporting process). */
function recordBaseline({ partner, currentMinutes, tools = '', pain = '' }) {
  const s = loadState();
  if (!s.partners[partner]) initPartner({ partner });
  const st = loadState();
  st.partners[partner].baseline = {
    current_report_minutes: Number(currentMinutes),
    tools, pain, recorded_at: new Date().toISOString(),
  };
  saveState(st);
  return st.partners[partner].baseline;
}

/** Record one weekly cycle's measurements for a partner. */
function logWeek({ partner, n, used, delivered, accepted, supportMinutes, ttfaMin, note = '' }) {
  const s = loadState();
  if (!s.partners[partner]) initPartner({ partner });
  const st = loadState();
  const wk = Number(n);
  if (wk < 1 || wk > GATES.WEEKS) throw new Error(`week must be 1..${GATES.WEEKS} (got ${n})`);
  st.partners[partner].weeks[wk] = {
    used: !!Number(used),
    outputs_delivered: Number(delivered) || 0,
    outputs_accepted: Number(accepted) || 0,
    support_minutes: Number(supportMinutes) || 0,
    time_to_first_accepted_result_min: ttfaMin != null ? Number(ttfaMin) : null,
    note,
    recorded_at: new Date().toISOString(),
  };
  saveState(st);
  return st.partners[partner].weeks[wk];
}

/** Record the exit decision (week 4): tier they'd buy, whether they'd pay, support. */
function recordDecision({ partner, option, supportMinutes, willingToPay, cancellationReason = '' }) {
  const s = loadState();
  if (!s.partners[partner]) initPartner({ partner });
  const st = loadState();
  st.partners[partner].decision = {
    chosen_option: option ? String(option).toUpperCase() : null,
    support_minutes: supportMinutes != null ? Number(supportMinutes) : null,
    willing_to_pay: !!Number(willingToPay),
    cancellation_reason: cancellationReason,
    recorded_at: new Date().toISOString(),
  };
  saveState(st);
  return st.partners[partner].decision;
}

// ── Per-partner derived metrics ─────────────────────────────────────────────
function partnerMetrics(p) {
  const weeks = Object.values(p.weeks || {});
  const weeksUsed = weeks.filter(w => w.used).length;
  const delivered = weeks.reduce((s, w) => s + (w.outputs_delivered || 0), 0);
  const accepted = weeks.reduce((s, w) => s + (w.outputs_accepted || 0), 0);
  const acceptanceRate = delivered > 0 ? accepted / delivered : null;
  const ttfa = weeks
    .map(w => w.time_to_first_accepted_result_min)
    .filter(v => v != null);
  const repeatUse = weeksUsed >= GATES.REPEAT_USE_MIN_WEEKS;
  let contribution = null;
  const d = p.decision;
  if (d && d.willing_to_pay && d.chosen_option && d.support_minutes != null) {
    contribution = computeContribution(d.chosen_option, d.support_minutes);
  }
  return {
    partner: p.partner,
    weeks_used: weeksUsed,
    repeat_use: repeatUse,
    outputs_delivered: delivered,
    outputs_accepted: accepted,
    acceptance_rate: acceptanceRate == null ? null : Math.round(acceptanceRate * 1000) / 1000,
    first_accepted_result_min: ttfa.length ? Math.min(...ttfa) : null,
    willing_to_pay: !!(d && d.willing_to_pay),
    chosen_option: d ? d.chosen_option : null,
    contribution_pct: contribution ? contribution.contributionPct : null,
    meets_contribution_gate: contribution ? contribution.meetsGate : null,
    cancellation_reason: d ? d.cancellation_reason : null,
  };
}

/**
 * Evaluate the §7 primary gate + the pre-committed PASS/PARTIAL/FAIL branch.
 */
function evaluate(injectedState) {
  const s = injectedState || loadState();
  const partners = Object.values(s.partners);
  const perPartner = partners.map(partnerMetrics);

  // Gate 1: >= 3 of 5 repeatedly use (used in >= 3 of 4 weeks)
  const repeatUsers = perPartner.filter(m => m.repeat_use).length;
  const gate1 = repeatUsers >= GATES.REPEAT_USE_MIN_PARTNERS;

  // Gate 2: avg acceptance >= 80% (averaged across partners who received outputs)
  const withOutputs = perPartner.filter(m => m.acceptance_rate != null);
  const avgAcceptance = withOutputs.length
    ? withOutputs.reduce((sum, m) => sum + m.acceptance_rate, 0) / withOutputs.length
    : null;
  const gate2 = avgAcceptance != null && avgAcceptance >= GATES.ACCEPTANCE_MIN_PCT;

  // Gate 3: paying partners choose a price leaving >= 60% contribution at measured support
  const payers = perPartner.filter(m => m.willing_to_pay && m.contribution_pct != null);
  const payersClearing = payers.filter(m => m.meets_contribution_gate);
  // gate holds if there ARE payers and ALL paying partners clear 60% at their tier
  const gate3 = payers.length > 0 && payersClearing.length === payers.length;

  const allHold = gate1 && gate2 && gate3;

  // Pre-committed branches (§7)
  let branch, branchAction;
  if (allHold) {
    branch = 'PASS';
    branchAction = 'Recommend a bounded, authorized paid launch of the winning tier — still a SEPARATE Vinta approval, now backed by evidence.';
  } else if (gate1 && (avgAcceptance != null && avgAcceptance >= GATES.ACCEPTANCE_MIN_PCT) && payers.length > 0 && !gate3) {
    // reports/recs rejected on price but usage+acceptance there
    branch = 'PARTIAL';
    branchAction = 'Sell the report-only tier (A) first; keep recommendations/repairs as reviewed proposals. Do NOT widen the platform.';
  } else if (payers.length === 0) {
    branch = 'FAIL';
    branchAction = 'No one pays after a well-run pilot — stop widening; test a DIFFERENT narrow job. A failed pricing hypothesis must NOT trigger an app rewrite (report §6).';
  } else {
    branch = 'PARTIAL';
    branchAction = 'Some gates held, some did not — fall back to the narrowest tier that cleared, keep proposals reviewed, do not widen.';
  }

  return {
    cohort: { enrolled: partners.length, target: GATES.COHORT_SIZE },
    gates: {
      gate1_repeat_use: {
        pass: gate1, repeat_users: repeatUsers,
        threshold: `>= ${GATES.REPEAT_USE_MIN_PARTNERS} of ${GATES.COHORT_SIZE} partners used in >= ${GATES.REPEAT_USE_MIN_WEEKS} of ${GATES.WEEKS} weeks`,
      },
      gate2_acceptance: {
        pass: gate2,
        avg_acceptance_rate: avgAcceptance == null ? null : Math.round(avgAcceptance * 1000) / 1000,
        threshold: `avg >= ${GATES.ACCEPTANCE_MIN_PCT}`,
      },
      gate3_contribution: {
        pass: gate3, payers: payers.length, payers_clearing_60pct: payersClearing.length,
        threshold: `all paying partners' chosen tier leaves >= ${Math.round(GATES.CONTRIBUTION_MIN_PCT * 100)}% contribution at measured support`,
        break_even_support_minutes: { A: breakEvenSupportMinutes('A'), B: breakEvenSupportMinutes('B') },
      },
    },
    primary_gate_pass: allHold,
    branch,
    branch_action: branchAction,
    per_partner: perPartner,
    note: 'Billing is deferred/simulated; paid INTENT measured, no charge taken. Launch/charge remain RESERVED for Vinta even on PASS.',
  };
}

// ── CLI ─────────────────────────────────────────────────────────────────────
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
  try {
    if (cmd === 'init') {
      console.log(JSON.stringify(initPartner({ partner: a.partner, stack: a.stack, note: a.note }), null, 2));
    } else if (cmd === 'baseline') {
      console.log(JSON.stringify(recordBaseline({ partner: a.partner, currentMinutes: a.minutes, tools: a.tools, pain: a.pain }), null, 2));
    } else if (cmd === 'week') {
      console.log(JSON.stringify(logWeek({
        partner: a.partner, n: a.n, used: a.used, delivered: a.delivered,
        accepted: a.accepted, supportMinutes: a.support, ttfaMin: a.ttfa, note: a.note,
      }), null, 2));
    } else if (cmd === 'decide') {
      console.log(JSON.stringify(recordDecision({
        partner: a.partner, option: a.option, supportMinutes: a.support,
        willingToPay: a.pay, cancellationReason: a.reason,
      }), null, 2));
    } else if (cmd === 'evaluate') {
      console.log(JSON.stringify(evaluate(), null, 2));
    } else {
      console.log('usage: tracking-instrument.js <init|baseline|week|decide|evaluate> [flags]');
      console.log('  no partner is ever contacted by this tool — it records measurements only (contact is RESERVED for Vinta).');
    }
  } catch (e) {
    console.error('ERROR:', e.message);
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = { GATES, initPartner, recordBaseline, logWeek, recordDecision, partnerMetrics, evaluate, loadState, saveState, get STATE_PATH() { return statePath(); } };
