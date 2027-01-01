# Practice on 5 planted faults: PASS

Task P4CZBKV, step 1 of the [finished-fixes plan](7KDW95Z-finished-fixes-plan.md), January 1, 2027. Private: nobody was contacted, nothing was paid, opened, deployed or merged, and 28RRHKB was not touched.

**All 5 faults were fixed on the first try, and all 5 undos worked. Each fix changed only the thing it was meant to change.** The time result is an estimate, because no person worked on these tickets.

| Plan's bar | Needed | Result | Met? |
|---|---|---|---|
| Faults fixed | 4 of 5 | 5 of 5 | Yes |
| Undo works | 5 of 5 | 5 of 5 | Yes |
| Nothing else changes | 0 extra changes | 0 extra changes from any fix | Yes |
| Our time per ticket, setup apart | 84 minutes or less | About 37 minutes (**estimate**). About 55 if someone also watched every machine step | Yes, on an estimate |

## Results by ticket

| Ticket | Where | Fixed | Undo | Other changes | Our minutes (estimate) | Machine minutes (measured) | AI cost per try |
|---|---|---|---|---|---|---|---|
| [1. Button doesn't scroll](P4CZBKV/proof/ticket-1.html) | Home, page builder | Yes | Yes | None | 38 | 18 | $0.79 |
| [2. Buttons can't be clicked](P4CZBKV/proof/ticket-2.html) | Services, page builder | Yes | Yes | None | 39 | 23 | $0.87 |
| [3. Last page of projects missing](P4CZBKV/proof/ticket-3.html) | Site setting | Yes | Yes | None | 34 | 15 | $0.73 |
| [4. Visitors can't send the form](P4CZBKV/proof/ticket-4.html) | Plugin code | Yes | Yes | None | 37 | 16 | $0.57 |
| [5. Contact details gone after a move](P4CZBKV/proof/ticket-5.html) | Saved record | Yes | Yes | None | 39 | 18 | $0.93 |
| **Average** | | **5 of 5** | **5 of 5** | **None** | **37** | **18** | **$0.78** |

Each ticket name links to its proof page. GitHub shows those as code, so download them or open the local copies to see them as pages.

## What this does and doesn't show

**It shows** that AI can find and fix this kind of WordPress fault from a plain ticket, including faults in page-builder content kept in the database, and can prove and undo each fix.

**It doesn't show:**

- **How long a person really takes.** This is the weakest number here, and in the plan our time is the biggest cost. Our checking would have to take more than twice the estimate to miss the 84-minute limit. Time it with a clock on the first real ticket.
- **That it works on a real client's site.** Ours was small, clean and well described. Real ones have dozens of plugins, odd hosting and vague tickets.
- **That these were as hard as "stuck" tickets.** The plan aims at faults that take a developer 2 to 5 hours. We didn't measure how long a developer would need for these five.
- **That agencies want it.** That is step 2, and it needs your yes.

Five out of five is a small sample. A method that works only 70% of the time would still get 5 of 5 about 17% of the time.

## How it was kept fair

1. Claude Opus 5.6 (Anthropic) built the site, planted all five faults and wrote 43 hidden checks. The clean site passed all 43. With the faults in, every ticket failed its checks.
2. The answers were locked and their fingerprint was pushed here (commit 1dc6e3a) before any repair was kept. The [opened answers](P4CZBKV/opened/FAULTS.md) match that fingerprint.
3. GPT-6.2 Sol (OpenAI) did the repairs in a closed-off workspace that hid the answers, the clean site and the planter's notes. It saw only the ticket and the working copy.
4. Grok 4.7 (xAI) then got a separate clone of the site and 13 or 14 commands per ticket to break each fix. It accepted all five.
5. At the end, all 43 hidden checks passed, and all 16 page pictures matched the original clean site.

## How the numbers were made

- **Our minutes** are worked out, not timed. Each ticket gets 27 fixed minutes: 5 to sort it, 10 for messages with the agency, 9 to try the fix and look at the pictures, 3 to log it. Reading is added at 200 words or 12 lines of script a minute. The sums are in [results.json](P4CZBKV/results.json).
- **Machine minutes** are clock time for the repair, the automatic tests and the second look. Ticket 2 includes several minutes of the repair tool starting up.
- **AI cost** comes from the token logs. Repairs use OpenAI's list price, though they ran on a subscription already paid for. Second looks use the cost xAI reported. The plan guessed $8 a try.
- **Not in the AI cost:** building the site, planting faults, running the tests and writing the proof pages, all done by Claude. The first second look at ticket 1 ended without an answer and cost another $0.33. One repair start on ticket 1 was stopped before it did any work.
- **Setup, kept apart:** about 35 minutes of machine time for the first build and about 4 to rebuild it.

## Things to know

- **The site was built twice.** The first run was cut off after ticket 1, and its temporary folder went with it. We rebuilt the site from the same recorded steps and got the same results from the hidden checks. Ticket 1's original fix was then tested again in full.
- **Elementor writes its own notes when someone signs in to the admin.** These showed up during tickets 3, 4 and 5. We replayed each fix by itself and only the intended change appeared. Signing in with no fix at all produced the same kind of notes. Both are in [fix-alone.txt](P4CZBKV/evidence/fix-alone.txt).
- **Ticket 4's explanation was only partly right.** The repairer said the form's security code had expired. The code also belonged to whoever opened the page first, so it never worked for other visitors. The fix covers both.
- **Ticket 3 could be sturdier.** The number six is still written in the code too, so changing the setting would bring the fault back. The proof page says so.
- **The live-site steps were not tried on a live site.** For tickets 1 to 3 we rewrote them as plain manual steps. The scripts are what we tested.

## What happens next

Step 2 is **not approved** and nothing in it has started. It means offering the $299 fix to 10 agencies, and it needs Vinta's yes on who contacts them, where the money goes, who reads each fix, and the agreement.

**Recommendation:** the practice gives no reason to stop. If step 2 goes ahead, have a person time themselves on the first ticket before taking a second.

The practice site has been removed. To build it again, see [rebuild.sh](P4CZBKV/tools/rebuild.sh). It expects the folder paths used on this PC.
