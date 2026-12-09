#!/usr/bin/env node
'use strict';
/**
 * pilot/verify-pilot-kit.js — Stage 6 (task 3ETEXVG)
 *
 * Verifier for the Stage 6 pilot kit. Proves, with a pass count and negative
 * controls, that:
 *   (1) the contribution lib reproduces pilot-packet §3 EXACTLY,
 *   (2) the deferred-billing harness can NEVER take a real charge,
 *   (3) the tracker evaluates the §7 gates + PASS/PARTIAL/FAIL branch correctly,
 *   (4) the markdown deliverables exist and carry the §4 verbatim scope and the
 *       DRAFT / DO-NOT-SEND guardrails.
 *
 * Run: node pilot/verify-pilot-kit.js
 */

const fs = require('fs');
const path = require('path');
const contrib = require('./lib/contribution');
const billing = require('./billing-harness');
const tracker = require('./tracking-instrument');

let pass = 0, fail = 0;
const fails = [];
function ok(name, cond) {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; fails.push(name); console.log(`  ✗ ${name}`); }
}
function approx(a, b, tol = 0.02) { return Math.abs(a - b) <= tol; }

console.log('\n== 1. Contribution lib reproduces pilot-packet §3 ==');
// Packet §3 published contribution figures (dollars) at low/expected/high support:
// A $49:  5min 42.61 | 10min 38.45 | 20min 30.11
// B $99: 10min 82.50 | 20min 74.16 | 35min 61.66
// C $199:20min 160.25|40min 143.59 | 70min 118.59
ok('A/5min  = $42.61', approx(contrib.computeContribution('A', 5).contribution, 42.61));
ok('A/10min = $38.45', approx(contrib.computeContribution('A', 10).contribution, 38.45));
ok('A/20min = $30.11', approx(contrib.computeContribution('A', 20).contribution, 30.11));
ok('B/10min = $82.50', approx(contrib.computeContribution('B', 10).contribution, 82.50));
ok('B/20min = $74.16', approx(contrib.computeContribution('B', 20).contribution, 74.16));
ok('B/35min = $61.66', approx(contrib.computeContribution('B', 35).contribution, 61.66));
ok('C/20min = $160.25', approx(contrib.computeContribution('C', 20).contribution, 160.25));
ok('C/40min = $143.59', approx(contrib.computeContribution('C', 40).contribution, 143.59));
ok('C/70min = $118.59', approx(contrib.computeContribution('C', 70).contribution, 118.59));
// Gate boundary: A & B clear 60% even at the HIGH support column (packet §3)
ok('A clears 60% at high (20min)', contrib.computeContribution('A', 20).meetsGate === true);
ok('B clears 60% at high (35min)', contrib.computeContribution('B', 35).meetsGate === true);
// C sits right at/below the line under heavy support (packet: 59.6% at 70min)
ok('C fails 60% at 70min (marginal, packet 59.6%)', contrib.computeContribution('C', 70).meetsGate === false);
// Break-even sanity: A ~20.8min, B ~37.7min
ok('break-even A ≈ 20.8min', approx(contrib.breakEvenSupportMinutes('A'), 20.8, 0.5));
ok('break-even B ≈ 37.7min', approx(contrib.breakEvenSupportMinutes('B'), 37.7, 0.5));

console.log('\n== 2. NEGATIVE CONTROL: billing harness refuses any real charge ==');
ok('REAL_CHARGES_ENABLED is false', billing.REAL_CHARGES_ENABLED === false);
// Negative control: with a live-approval token present, the guard MUST throw.
let threwWithToken = false;
const savedEnv = process.env.VINTA_LIVE_BILLING_APPROVAL;
process.env.VINTA_LIVE_BILLING_APPROVAL = 'pretend-approval';
try { billing.assertNoRealCharge('verifier negative control'); }
catch (_) { threwWithToken = true; }
finally { if (savedEnv === undefined) delete process.env.VINTA_LIVE_BILLING_APPROVAL; else process.env.VINTA_LIVE_BILLING_APPROVAL = savedEnv; }
ok('live-approval token → guard throws (no silent charge path)', threwWithToken === true);
// Positive control: with NO token and charges disabled, the guard is a no-op.
let noThrowDeferred = true;
try { billing.assertNoRealCharge('verifier positive control'); } catch (_) { noThrowDeferred = false; }
ok('deferred mode → guard does not block measurement', noThrowDeferred === true);
// The harness imports no payment SDK / network client.
const harnessSrc = fs.readFileSync(path.join(__dirname, 'billing-harness.js'), 'utf8');
ok('no stripe/paypal/http client imported', !/require\(['"](stripe|paypal|https?|axios|node-fetch)['"]\)/.test(harnessSrc));

console.log('\n== 3. Tracker evaluates §7 gates + branches (synthetic states) ==');
// Build a PASS cohort: 5 partners, 4 repeat-users, acceptance ~87%, all payers clear 60%.
function partner(id, weeksUsed, delivered, accepted, opt, support, pay) {
  const weeks = {};
  for (let w = 1; w <= 4; w++) {
    weeks[w] = { used: w <= weeksUsed, outputs_delivered: delivered, outputs_accepted: accepted,
                 support_minutes: support, time_to_first_accepted_result_min: 30 };
  }
  return { partner: id, weeks, decision: { chosen_option: opt, support_minutes: support, willing_to_pay: pay, cancellation_reason: '' } };
}
const passState = { partners: {
  P1: partner('P1', 4, 6, 6, 'B', 20, 1),
  P2: partner('P2', 4, 6, 5, 'B', 25, 1),
  P3: partner('P3', 3, 6, 5, 'A', 10, 1),
  P4: partner('P4', 2, 6, 5, 'B', 20, 1),  // not a repeat user
  P5: partner('P5', 4, 6, 6, 'A', 15, 1),
}};
const passEval = tracker.evaluate(passState);
ok('PASS: gate1 repeat-use holds (4 users)', passEval.gates.gate1_repeat_use.pass === true);
ok('PASS: gate2 acceptance holds (>=80%)', passEval.gates.gate2_acceptance.pass === true);
ok('PASS: gate3 contribution holds (all payers clear)', passEval.gates.gate3_contribution.pass === true);
ok('PASS: branch = PASS', passEval.branch === 'PASS' && passEval.primary_gate_pass === true);

// NEGATIVE CONTROL: gate3 breaks when a paying partner is on B with crushing support (>37.7min).
const failContribState = JSON.parse(JSON.stringify(passState));
failContribState.partners.P1.decision.support_minutes = 60; // B at 60min → <60% contribution
const failContribEval = tracker.evaluate(failContribState);
ok('NEG CTRL: B@60min support fails gate3', failContribEval.gates.gate3_contribution.pass === false);
ok('NEG CTRL: not a PASS when contribution gate fails', failContribEval.primary_gate_pass === false);

// FAIL branch: nobody willing to pay.
const failState = JSON.parse(JSON.stringify(passState));
Object.values(failState.partners).forEach(p => { p.decision.willing_to_pay = false; });
const failEval = tracker.evaluate(failState);
ok('FAIL branch when no one pays', failEval.branch === 'FAIL');

// NEGATIVE CONTROL: low acceptance breaks gate2.
const lowAcceptState = JSON.parse(JSON.stringify(passState));
Object.values(lowAcceptState.partners).forEach(p => { Object.values(p.weeks).forEach(w => { w.outputs_accepted = 3; }); }); // 3/6 = 50%
const lowAcceptEval = tracker.evaluate(lowAcceptState);
ok('NEG CTRL: 50% acceptance fails gate2', lowAcceptEval.gates.gate2_acceptance.pass === false);

console.log('\n== 4. Deliverable docs exist with verbatim scope + guardrails ==');
const root = path.join(__dirname, '..');
const agreement = path.join(root, '3ETEXVG-partner-agreement.md');
const outreach = path.join(root, '3ETEXVG-outreach-templates.md');
const trackingDoc = path.join(root, '3ETEXVG-tracking-instrument.md');
ok('partner agreement exists', fs.existsSync(agreement));
ok('outreach templates exist', fs.existsSync(outreach));
ok('tracking-instrument doc exists', fs.existsSync(trackingDoc));
if (fs.existsSync(agreement)) {
  const t = fs.readFileSync(agreement, 'utf8');
  // §4 verbatim anchors
  ok('agreement carries §4 included scope verbatim', t.includes('weekly automated health check') && t.includes('deterministic re-run'));
  ok('agreement carries §4 excluded scope verbatim', t.includes('automatic deployment of any change without approval') && t.includes('uptime/SLA guarantees'));
  ok('agreement states NO charge during pilot', /no charge|not charged|deferred|simulated/i.test(t));
}
if (fs.existsSync(outreach)) {
  const t = fs.readFileSync(outreach, 'utf8');
  ok('outreach marked DRAFT / DO NOT SEND', /DRAFT/i.test(t) && /do not send/i.test(t));
  ok('outreach says contact is RESERVED for Vinta', /reserved/i.test(t));
}

console.log(`\n== RESULT: ${pass}/${pass + fail} checks passed ==`);
if (fail) { console.log('FAILED:', fails.join(' | ')); process.exit(1); }
console.log('ALL PASS — pilot kit verified (reversible; no outreach, no live price, no charge).');
