#!/usr/bin/env bash
# Rebuild every sample from the demo pages. Both weeks are our own pages; the dates are examples.
set -euo pipefail
cd "$(dirname "$0")"
C=samples/checks; U1=https://demo-agency.example; U2=https://cloudflow.example
node check-fixture.js ../../fixtures/demo-site-1.html --url $U1 --name "Demo Agency" --at 2026-12-24T14:00:00Z --out $C/demo-agency-week-1.json
node check-fixture.js fixtures/demo-site-1-week-2.html --url $U1 --name "Demo Agency" --at 2026-12-31T14:00:00Z --out $C/demo-agency-week-2.json
node check-fixture.js ../../fixtures/demo-site-2.html --url $U2 --name "CloudFlow" --at 2026-12-24T14:05:00Z --out $C/cloudflow-week-1.json
node check-fixture.js fixtures/demo-site-2-week-2.html --url $U2 --name "CloudFlow" --at 2026-12-31T14:05:00Z --out $C/cloudflow-week-2.json
NOTE="These are our own demo pages, not a customer's site. The dates are examples."
node build-report.js --option A --check $C/demo-agency-week-1.json --sample "$NOTE" --out samples/option-a-first-week.html
node build-report.js --option A --check $C/demo-agency-week-2.json --previous $C/demo-agency-week-1.json --sample "$NOTE" --out samples/option-a-week-2.html
node build-report.js --option B --check $C/demo-agency-week-2.json --check $C/cloudflow-week-2.json --previous $C/demo-agency-week-1.json --previous $C/cloudflow-week-1.json --recs samples/checks/recommendations-week-2.json --sample "$NOTE" --out samples/option-b-week-2.html
