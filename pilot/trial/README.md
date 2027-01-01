# Running the 5-partner trial (28RRHKB)

Branch only. **No partner exists, nobody was contacted, nothing was charged.** The decision page is `28RRHKB-go-no-go.md`.

```
node pilot/trial/verify-trial.js     # the rules, with made-up check results (seconds, no network)
node pilot/trial/dry-run.js          # the whole 4 weeks with 5 fake partners on our own sites (about 45 minutes, live)
node pilot/trial/trial.js            # the commands
```

The saved run in `dry-run/` (2027-01-01, 44 minutes, 0 failures) used commit d111ef4. One change came after it: the AI now sees every place a problem was found, not the first 12, so a saved sample may still say some are "not listed". That change was tested with the real AI on the run's own week 1 results.

## How a week goes

1. `trial.js run` checks the sites of every partner whose week is due, builds the report and writes a draft message. Start it once a day: a finished week never runs twice, and a failed one is tried again the next day.
2. `trial.js status` lists what waits for a person. Read the report and the message, send them by hand, then `trial.js sent P1 1`.
3. When they answer: `trial.js answers P1 1 --used 1 --accepted 5 --support 20`. `accepted` is how many of the problems in the report they could use as they were. `support` is our minutes that week. No answer: `--none`, which counts as a week they did not use it. Correct a mistake by giving the command again; the gates follow.
   The talks before week 1 and after week 4 are research, not service, so do not count them as support.
4. After week 4: `trial.js decide`, then `trial.js evaluate`. There is no verdict until all 5 places are filled and every partner has answered.

They can leave at any time: `stop`, and `forget` to delete what names them.

## What it will not do

- **Check a site Vinta does not own** until Vinta's answer is on record with `trial.js go`. It is asked again before every visit.
- **Send.** There is no mail code. Every message is a file that starts with `DRAFT. NOT SENT.`
- **Charge.** The billing record stores intent only. `real_charges_taken` stays 0.
- **Sign up** a sixth partner, Option C, anyone who has not signed, or anyone who accepted an older text of the agreement.
- **Make up a missed week.** It shows as missed.

## Where things are

Partners' data is in `~/.vintinuum/website-check/trial/`, readable by the owner only, never in this public repo. `PILOT_TRIAL_DIR` moves it.
The weekly messages are in `3ETEXVG-outreach-templates.md`. The gates are in `pilot/tracking-instrument.js` and did not change.

**Who writes the recommendations.** `PILOT_WRITER` is a list, tried in order: Claude, then Gemini, then Grok by default, so the trial does not depend on one company.
The model gets one problem at a time and has no tools. Answers that name an address the check never saw, or promise a result, are thrown away. If none is usable the report prints the standard advice.
A model on this machine also works (`ollama:<model>`), but it did not answer within 5 minutes here while the PC was busy.
