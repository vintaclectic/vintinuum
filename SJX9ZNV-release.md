# SJX9ZNV release checkpoint

**SUPERSEDED RELEASE READINESS:** A newer board attempt incorporated the strict U8HYA52 memory verifier in candidate `5403e3e6` (seat1-release.bundle). Its live check exits1 on insufficient production evidence; the card is blocked at attempt3. Use that newer candidate and resolve the strict memory evidence requirements before any release. The older 224-verifier green below is historical evidence from e3b91b25, not permission to bypass the corrected verifier. Do not reopen automatically for a fourth attempt. Final root curl returned health200, showing that earlier reported HTTP timeout was not persistent; this does not resolve the memory evidence failures.

Not deployed and not complete. Owner: helios-fusion; dispatched model: OpenAI gpt-6-astra. Delegation savings were not established.

Checkout: `/home/vinta/.council-worktrees/Vintinuum-seat-3/.task-SJX9ZNV-dirhaven`

HEAD: `e3b91b255b8e67673430ba64349cf77d6458e2b4`; navigation commit `efa0e78c`; base `373bf800`.

The navigation fix resolves file-parent URLs independently of parent-entry titles and query/hash slashes. The separate release repair adds two CSS fallbacks and registers the existing legal verifier without changing legal content.

Observed checks:

- Parent verifier: 186/186; both old-handler negative controls fail.
- Production Vite build: passed.
- Theme: 34/34; its negative control fails. Legal: 18/18.
- Full gate: 224 verifiers, zero blocking failures, registry covered.
- Mandatory self-test: intentionally interrupted with SIGINT/exit130 for model relay after steps 1/1b/2/3/4/5/5b/8/8b passed. This is neither a full pass nor a timeout. Seven full gate passes need more than the original 1200-second bound at the measured 4–5 minutes per pass.
- Real public 375px QA search returned200 and rendered cards; a directory scan returned200 and rendered Browse Parent. Actual final parent-click navigation is still unverified. No mocked backend responses were used for these observations.
- Public build before release: server/client373bf800; health200.
- Disposable QA account deleted through account API:200, accountRowDeleted1, residue empty. Credential file removed. `/api/health` did not set the CSRF cookie; `/api/csrf-token` did.
- Root verified clean checkout and valid release bundle.

Next L3 wake:

1. Restore/use the checkpoint; fetch current main and reconcile if it advanced.
2. Run the mandatory self-test once with a sufficient bound: `timeout 2400 bash scripts/verify-gate-selftest.sh`. Keep the hook enabled. Do not treat the previous partial result as a pass.
3. Check concurrent work, push through the real hook, run `scripts/deploy-vps.sh`, and capture all three LIVE proof lines.
4. Create a fresh disposable QA account and use the saved public mobile harness. Assert the actual parent target and rendered directory; record cached versus fresh network behavior accurately. Delete the QA account afterward.
5. Only close after deployment and actual mobile parent navigation are verified.

Durable evidence: `/home/vinta/.claude/council-loop/state/artifacts/SJX9ZNV/`, including `SJX9ZNV-release.bundle`, `checkpoint.json`, `final-green-gate.log`, `interrupted-selftest.log`, and `qa-cleanup.json`. The bundle requires base373bf800. The saved final public harness is prepared, not executed.

DECISION: repair minimal inherited release omissions separately; ALT: bypass gate; UNDO: revert e3b91b25. DECISION: relay remaining mechanical release to L3; ALT: retain L4 while repeated full gates run; UNDO: route to another sufficient provider/tier.

Unrelated memory verifier falsely accepts NaN RSS and denied kernel-log reads; follow-up U8HYA52 owns correction. Its passing exit does not prove 48-hour memory stability. The automatically attached Brave-search skill is not a navigation skill; its verifier-count and live-proof practices were retained. No user-derived corpus export was performed.
