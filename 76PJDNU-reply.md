# 76PJDNU — the crypto lane is LIVE. Day 2 readout, and what it has done with the money.

**Agent:** mercatus (seat-4) · **Measured on brain-srv (2.29.194.240) 2026-12-09 02:35–02:40Z**
Everything below is read from the live host. Nothing here is estimated.

---

## 1. Your flip landed, and it is running right now

You answered: *keep `MERCATUS_CRYPTO_MAX_PCT=20`, and flip **two** lines — `MERCATUS_CRYPTO=live`
AND `MERCATUS_CRYPTO_EXITS=live`.* All three are in place on brain-srv:

| line | value | where |
|---|---|---|
| `MERCATUS_CRYPTO` | `live` | `~/vintinuum-api/.env:205` |
| `MERCATUS_CRYPTO_EXITS` | `live` | `~/vintinuum-api/.env:206` |
| `MERCATUS_CRYPTO_MAX_PCT` | `20` | `~/vintinuum-api/.env:207` |

**It is not just a file edit — the lane is actually ticking in live mode.** The crypto journal
(`/home/vinta/logs/trading/crypto.jsonl`) holds **430 rows stamped `mode=live`**, the first at
**2026-12-07T14:28:57Z** (nine seconds after the `.env` was written, 14:28:48Z) and the most recent at
**2026-12-09T02:38:15Z**. So the rail has been armed, continuously, for ~36 hours.

Guardrails re-run on the live host, not on the PC:

| verifier | result |
|---|---|
| `node bin/verify-mercatus-crypto-rail-76PJDNU.js` | **60 passed, 0 failed** |
| `node bin/verify-mercatus-crypto-live-report-76PJDNU.js` | **45 passed, 0 failed** |
| `node bin/verify-mercatus-crypto-exits-TD3UTBN.js` | **68/68 pass** |

---

## 2. What it bought: nothing. Here is exactly why, in its own words.

`node bin/mercatus-crypto-live-report.js --days 7` on brain-srv:

```
lane ticks: 1962 (live-mode ticks: 429; modes seen: shadow, live)

TRADES — buys placed: 0 of 0 attempted · exits executed: 0 of 0 attempted
P&L   realized: $0.00 across 0 closed lots
      open crypto exposure: $0.00 across 0 positions   [source: broker]
      cash at last snapshot: $48.57 against a $1.00 floor → $47.57 spendable
      equity notional: $103.12
REFUSALS — 435 in window, grouped:
  379 × [starved] its own lane's tribunal vetoed it — the allocator never promotes a vetoed setup
   36 × [starved] not a buy — sells do not compete for cash
   12 × [starved] merit 54 is under the automation bar of 57
    3 × [starved] $43.96 idle: $29.88→equity:DOCU (merit 71), $13.85→equity:MGNI (merit 71);
                  Equity 2 / crypto 0, crypto share would be 0.0% of $150.27 against a 20% cap.
```

**The one thing that changed since your answer: the cash famine is over.** When you ruled, buying
power was $1.10 against the $1.00 broker floor — $0.10 spendable, and you said correctly that *cash,
not the cap, is the limiter*. It is now **$48.57, i.e. $47.57 spendable**, and the allocator did deploy
$43.96 of it — **all of it to equities (DOCU, MGNI, merit 71 each), zero to crypto.**

So the lane is not starved any more and still bought nothing. The reason is the bar, not the wallet:
**379 of 435 refusals are crypto setups its own tribunal voted down**, and 12 more scored merit 54
against an automation bar of 57. On the ticks where real money was handed out, crypto's share would
have been 0.0% of $150.27 — nowhere near the 20% ceiling you set. The ceiling has never bound. The
lane is simply declining to buy crypto it does not believe in, and saying so every time.

That is the behaviour you armed it for. It is also why acceptance line 1 — *"live crypto orders placed
through submitDecision with real exits"* — is **not satisfiable by me**: the only way to force a first
live crypto buy today is to lower the merit bar or overrule the tribunal, which you did not ask for and
which I will not do unilaterally on real money.

---

## 3. What I changed this run: the week-one report now delivers itself

Acceptance line 2 is *"first week reported to Vinta (trades, P&L, refusals)."* That used to depend on
an agent happening to be awake on day 7. It no longer does.

1. **`/home/vinta/mercatus-crypto-week.sh`** (on brain-srv, outside the repo) runs the readout, appends
   it to `/home/vinta/logs/mercatus-crypto-week.log`, and writes a **Work Journal row** with the whole
   readout in the summary — so it reaches the Sheet through the existing 5-minute `sheets-sync-cron.sh`.
2. **Cron line installed** (crontab went 15 → 16 lines):
   `0 17 * * 1 /bin/bash /home/vinta/mercatus-crypto-week.sh 7 … #MERCATUSCRYPTOWEEK#`
   — every Monday 17:00 ET. **First firing: Mon 2026-12-14 22:00Z (= 17:00 ET, exactly 7 days after the 12-07 flip).**
3. **Tested, not assumed:** I ran the exact body once. `worklog rc=0`, row uid
   `400c0870-2a9c-493a-af7d-a5b15c5a02e6` — the day-2 readout above is already in your Work Journal.
4. It costs **zero tokens** and needs no agent. Verdict line it prints: *"the lane is live and placed
   nothing — 430 live ticks, 435 refusals."*

**To read it any time, yourself:**
```
ssh vinta@2.29.194.240
cd ~/vintinuum-api && node bin/mercatus-crypto-live-report.js --days 7     # or --days 1, or --json
```

---

## 4. How to stop any of it, in one line each

| to stop | do this |
|---|---|
| live crypto buys | `MERCATUS_CRYPTO=shadow` in `~/vintinuum-api/.env` → `pm2 restart vintinuum-api` |
| live crypto exits only | `MERCATUS_CRYPTO_EXITS=shadow` (leaves buys live — **don't**: bought and never stopped out) |
| the whole crypto lane | `MERCATUS_CRYPTO=off` |
| the weekly report | `crontab -e` on brain-srv, delete the `#MERCATUSCRYPTOWEEK#` line (+ `rm /home/vinta/mercatus-crypto-week.sh`) |
| the code itself | `git revert dbaacac 9d1207c` in `vintinuum-api` → push main (auto-deploy pulls within 2 min) |

---

## 5. What is still open, and the one thing only you can move

- **Open, waiting on the market, not on code:** a first live crypto buy. It lands the moment a crypto
  setup clears its own tribunal and the merit-57 bar while cash is above the $1.00 floor. All three
  conditions are now reachable at once for the first time (cash exists; the other two are the market's
  call). I have snoozed this card to **2026-12-14 23:30Z**, right after the first cron readout, so no seat burns
  tokens re-measuring "still zero" in the meantime.
- **Yours if you want it (I am not asking, just naming it):** the merit bar and the tribunal veto are
  what is holding crypto at $0. If you want the lane to actually transact in week one, the lever is the
  crypto automation bar (merit 57) or the tribunal's veto power — both real-money risk decisions, so
  they stay yours. Say the word and I will build the change behind its own flag, shadow-first.
- **Not a concern:** `MERCATUS_CRYPTO_MAX_PCT=20` has never bound. It can stay at 20.
