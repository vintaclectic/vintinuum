# Finished fixes for agencies: the reworked Vintinuum plan

Task 7KDW95Z, January 1, 2027. **Planning only.** Nothing was built, sent, charged or put live, and the trial card 28RRHKB was not touched.
For the two-minute version, read [7KDW95Z-summary.md](7KDW95Z-summary.md).

How to read the numbers:

- **Measured** means we counted it.
- **Estimate** means a reasoned guess that the test below would replace.
- **Our reading** means a conclusion we drew, not something a source says.
- Every linked page was opened on January 1, 2027.

## The verdict

**"Send us your backlog and we'll fix it" is a better product than the weekly check, but it is not a strong business as it stands.** There are four reasons:

1. **It is already sold, cheaply.** One company charges agencies $100 per site per month for unlimited tasks of up to about 30 minutes each. Another sells developer time at $30 an hour.
2. **Small fixes barely pay.** Checking a fix and talking to the client takes about as long as the fix itself. At about $50 a fix, we would roughly break even (estimate).
3. **We can't yet do the work most of these agencies need.** Nearly all of them build on WordPress. Our current repair offer covers plain site files only.
4. **Nobody has shown that agencies pay extra for proof.** Proof with every fix is the one thing we didn't find competitors advertising. That could be a gap, or a sign that nobody asks for it.

**A stronger version is to sell only the stuck tickets:** faults that would take a developer about 2 to 5 hours, at a fixed $299, with no fee if we don't fix them. AI saves real hours on those, while the checking time stays about the same. It is a better bet, but still unproven.

**Recommendation:** don't build anything yet. Practise on 5 planted faults, then put the $299 offer to 10 agencies. If fewer than 3 pay, stop.

## 1. Who buys it, what they hand over, what they get back

### The buyer

A web agency of 1 to 10 people that looks after 20 or more client sites, mostly on WordPress, and already sends some work out.

| What we know | Source | Helps or hurts |
|---|---|---|
| 78% of 210 agencies surveyed have 10 people or fewer | [WebPros 2026](https://www.webpros.com/key-takeaways-from-the-2026-state-of-wordpress-agencies-report/) (sells agency tools) | Helps: small teams, no spare developer |
| 53.8% of 621 do all client work themselves, so 46.2% send some out | [The Admin Bar 2026](https://theadminbar.com/2026-survey/) | Mixed: over half would have to change a habit |
| 38.4% earned under $50,000 in the year | [The Admin Bar 2026](https://theadminbar.com/2026-survey/) | Hurts: small budgets |
| The typical (median) rate they charge is $95 an hour | [The Admin Bar 2025](https://theadminbar.com/2025-survey/) | Sets what an hour saved is worth |
| Of those who don't outsource, 54% like to do everything themselves, 18% can't find a partner they trust and 17% find it too expensive | [ManageWP 2020](https://managewp.com/2020-wordpress-maintenance-survey-results-challenges-outsourcing/) (old, sells agency tools) | Hurts: trust comes before price |
| Only 1.6% of 618 build mainly on something other than WordPress; 58.3% use page builders such as Elementor or Divi | [The Admin Bar 2026](https://theadminbar.com/2026-survey/) (a WordPress community) | Hurts today: see section 2 |

We found no survey that says how many agencies have a backlog of fixes, or how they feel about AI working on client sites. **Demand is unknown.**

### What they hand over

1. **The tickets**, as an export from their own tool or a simple sheet: site, page, what is wrong, what it should do, how to see the fault, and who approves it.
2. **A copy to work on.** This is either the code repository or a staging copy of the site (a private duplicate), with personal data removed.
3. **A limited login for that copy only**, which expires when the job ends. We never take a password for the live site.
4. **Written confirmation** that their client allows outside help, and allows AI services to see the code.

### What they get back

For each ticket, they get one of two answers:

- **Fixed**, with a one-page proof: the fault before, the same check passing after, pictures of the affected pages before and after, exactly what changed, and how to undo it.
- **Not fixed**, with what we learned, and no fee.

## 2. How a fix is approved, tested and proven

| Step | What happens | Who decides |
|---|---|---|
| 1. Sort | We accept or refuse the ticket, and write one sentence that says what "fixed" means | Agency agrees to the sentence |
| 2. Reproduce | We make the fault happen on the copy and record it. If we can't, we stop: no fee | Us |
| 3. Fix | We make the smallest change that works, on the copy only | Us |
| 4. Test | The failing check must now pass. We compare the other key pages before and after, and re-run the site check to catch new problems | Automatic |
| 5. Second look | A different AI model from a different company tries to break the fix. Then a person reads the change | A person on our side |
| 6. Undo test | We undo the fix on the copy, confirm the old state returns, then apply it again | Automatic |
| 7. Approve | The agency reads the proof and says yes or no | Agency |
| 8. Publish | **The agency publishes it.** We never touch the live site | Agency |
| 9. Confirm | We look at the public page and record that the fix is there. If the same fault returns within 28 days, we redo it free | Us |

The 28 days match [Codeable's warranty](https://www.codeable.io/pricing/). Time spent on free repeat work counts against our limit in section 3.

**WordPress needs its own method.** The current Option C covers site files and rules out database content. But [Elementor keeps page content in the database](https://developers.elementor.com/docs/data-structure/), so a layout fix there is not a file change. For those pages we would hand over an exported page plus a written list of changes. Nothing we have built does this yet, and we found no record in the pieces we reviewed of a WordPress repair done for a client.

### What we refuse

- Any change made directly on a live site, or a site with no backup or safe copy.
- Checkout, payment, login and permission code.
- Hacked sites and security testing.
- Health, legal or financial records, or a copy that still holds real customer data.
- Anything we can't reproduce, or that has no clear "fixed".
- Promises of legal compliance, such as "this makes you ADA compliant".
- Redesigns, new features and writing new content.
- Work where the client hasn't allowed outside help or AI.

## 3. Price and cost to deliver

### What we measured

- We looked at 36 finished cards from our own board with "fix", "broken" or a similar word in the title. Almost all (35) were on Vintinuum.
- They used 89,809 AI tokens in the middle case, 210,015 on average, and 382,385 or more in the heaviest tenth.
- Our spend log averages $14.81 per million tokens for Claude Opus 5.6. That makes a fix about **$1.33 in the middle case, $3.11 on average and $5.66 at the heavy end**.
- 31 of the 36 were finished on the first try. We judged those ourselves on our own code, so expect worse on strangers' sites.
- One outside study looked at 567 code changes written with Claude Code: [83.8% were accepted, and 45.1% of those needed more changes first](https://arxiv.org/abs/2509.14745).

### What we had to estimate

Our time is priced at $50 an hour, as in the earlier plan. Card fees are [2.9% + $0.30](https://stripe.com/pricing). **Every other input in this table is an estimate.**

| | Small fix: good / expected / bad | Stuck ticket: good / expected / bad |
|---|---|---|
| Our minutes per ticket (sorting, reading, questions) | 13 / 28 / 60 | 35 / 60 / 120 |
| Setting up a new site, minutes per ticket | 4 / 15 / 30 | 20 / 45 / 90 |
| Tries needed | 1.1 / 1.3 / 1.8 | 1.2 / 1.6 / 2.2 |
| Extra minutes for each further try | 10 / 10 / 15 | 10 / 15 / 20 |
| AI cost per try, including the second look | $2 / $4 / $7 | $4 / $8 / $20 |
| Tickets we fail to fix, and don't charge for | 5% / 15% / 30% | 10% / 25% / 45% |

### The arithmetic

Expected case, stuck ticket at $299, site we haven't worked on before:

1. Our time: 60 + 45 + (0.6 × 15) = 114 minutes, at $50 an hour = **$95.00**
2. AI: 1.6 tries × $8 = **$12.80**
3. Cost per ticket tried: **$107.80**
4. One in four earns nothing, so cost per *paid* ticket: $107.80 ÷ 0.75 = **$143.73**
5. Card fee: $299 × 2.9% + $0.30 = **$8.97**
6. Left over: $299 − $143.73 − $8.97 = **$146.30, or 49%**

| Offer | Good | Expected | Bad |
|---|---|---|---|
| Small fix at $49, new site | $29 left (60%) | **$4 lost** | $92 lost |
| Small fix at $49, site we know | $33 left (67%) | $11 left (22%) | $56 lost |
| Small fix at $99, new site | $78 left (79%) | $45 left (45%) | $43 lost |
| **Stuck ticket at $299, new site** | $232 left (78%) | **$146 left (49%)** | $145 lost |
| **Stuck ticket at $299, site we know** | $250 left (84%) | **$196 left (66%)** | $8 lost |

Small fixes are assumed to be bought three at a time, so the 30-cent part of the card fee is shared. "Left" is before tax, insurance, finding customers and fixed costs.

**What this shows:**

- **Our time decides everything, not AI.** In the expected stuck ticket, time is $95 and AI is $12.80. The actual cash spent is about $26 per paid ticket; the rest is somebody's hours.
- **If we fix 3 of every 4 tickets, the time limit is 84 minutes per ticket tried**, all in. Above that we keep less than the 60% the earlier plan required. If we fix only 3 of 5, the limit drops to 64 minutes. A first ticket on a new site is expected to take 114 minutes, which misses both limits. A repeat ticket is expected to take 69 minutes, which meets the first limit but not the second. So this only works if agencies come back. The test therefore counts first-time setup separately.
- **The old Option C loses money.** It promised about 10 repairs for $199 a month and allowed 40 minutes of our time for all of them, which is 4 minutes each. At our expected $36.51 per small fix, 10 repairs cost $365. Don't offer it at that price.

### Recommended price to test

**$299 for one stuck ticket. Pay only after you've approved the fix.** No subscription, because nobody can promise a steady supply of stuck tickets.

| The same job done another way | 3 hours of work | 5 hours of work |
|---|---|---|
| [Codeable](https://www.codeable.io/pricing/), $80 to $120 an hour plus 17.5% | $282 to $423 | $470 to $705 |
| The agency's own time at the $95 they charge | $285 | $475 |
| [FixRunner for agencies](https://www.fixrunner.com/white-label-wordpress-support-and-maintenance/), $300 for 4 hours or $500 for 10 | $150 to $225 | $250 to $375 |
| [UnlimitedWP](https://unlimitedwp.com/pricing/), 40 hours for $1,200 | $90 | $150 |

**$299 is not the cheapest.** An agency that already buys developer hours in bulk pays less. What we would offer instead is a fixed price, no commitment, and no bill when the fix fails.

## 4. What is already sold

### Monitoring and reporting

| Product | Price | What matters for us |
|---|---|---|
| [WP Umbrella](https://wp-umbrella.com/pricing/) | **€1.99 or $2.19 per site per month: confirmed** | Includes white-label client reports, uptime and PageSpeed monitoring. Also [before-and-after screenshots with automatic undo](https://wp-umbrella.com/features/safe-updates/) for updates |
| [WP Umbrella cleanup](https://wp-umbrella.com/security-audit/) | €180 once | People repair a compromised site and hand over "a before and after report" |
| [WP Remote](https://wpremote.com/pricing/) | Free plan; paid from $1.67 per site per month, billed yearly | Scheduled client reports are in the free plan |
| [Watchful](https://watchful.net/pricing/) | $1.83 per site per month | Same category |

Our weekly check at $99 for 3 sites is $33 a site, about 15 times WP Umbrella's price. The two are not identical, but Vinta's concern is right: **the check alone is too basic to sell at that price.**

### People who do the fixes

| Service | Price | What you get |
|---|---|---|
| [WP SitePlan, for agencies](https://wpsiteplan.com/white-label/) | $100 per site per month, at least 5 sites | Unlimited tasks of about 30 minutes each, done in 1 to 2 business days |
| [WP Buffs, for agencies](https://wpbuffs.com/plans/white-label/) | $143.20 per site per month | Unlimited website edits |
| [UnlimitedWP](https://unlimitedwp.com/pricing/) | From $747 a month, or 40 hours for $1,200 | White-label developers, 24 to 48 hours typical, 14-day refund |
| [WP Tangerine](https://wptangerine.com/) | From $197 a month | Unlimited WordPress tasks, one business day |
| [WP Fix It](https://www.wpfixit.com/) | $47 once | "WordPress Site Broken? We'll Fix It Fast" |

### Freelance marketplaces

- [Codeable](https://www.codeable.io/pricing/): $80 to $120 an hour plus 17.5%, with a 28-day warranty. Speed and security work starts at $420.
- [Freelancer.com](https://www.freelancer.com/hire/wordpress): WordPress developers on the page asked $4 to $40 an hour.
- [Upwork](https://www.upwork.com/pricing/) and [Fiverr](https://www.fiverr.com/) blocked our reader, so we make no claim about their prices.

### AI tools

| Tool | Price | What it does |
|---|---|---|
| [FixRunner plans](https://www.fixrunner.com/plans/) | From $69 a month | **The closest rival.** AI makes changes on your site, checks it after updates and puts it back if one breaks it. Includes 90 minutes of human help |
| [GoWP](https://gowp.com/pricing/) | $99 per site per month | 50 AI edits you approve, plus 5 human edits of up to 30 minutes |
| [OTTO by Search Atlas](https://searchatlas.com/otto-seo/) | [From $99 a month](https://searchatlas.com/pricing/) | Puts search fixes and picture descriptions on live sites |
| [GitHub Copilot](https://github.com/features/copilot/plans) | From $10 a month | Works on a code repository and [can run its tests](https://docs.github.com/en/copilot/concepts/agents/cloud-agent/about-cloud-agent) |
| [Devin](https://devin.ai/pricing) and [Claude](https://claude.com/pricing) | From $20 a month | Coding agents an agency could run itself |

**Our reading:** an agency with a developer can already do much of this for $20 a month. AI fixes on live WordPress sites are already on sale too. None of the service pages above advertises a tested before-and-after proof with each ordinary fix. That is the only open space we found, and we don't know whether anyone wants it.

## 5. What we reuse

All of this stays on its branch.

| Piece | Where | Use here | What is missing |
|---|---|---|---|
| Real-site check (7VN2CYS) | `pilot/7VN2CYS-site-check` | Finds new faults after a fix (step 4) and confirms the live page (step 9) | It doesn't run page scripts, so it can't see many layout faults |
| Client report (6M8DX2W) | `pilot/6M8DX2W-client-report` | Design and week-to-week comparison become the proof page | Before-and-after pictures, the list of changes, undo steps |
| Intake page (TCM9SA2) | `pilot/TCM9SA2-website-check-page` | The form, its checks and its off switch | New wording, and fields for tickets and the working copy |
| Prospect list (7MXHMGN) | `pilot/7MXHMGN-trial-partners` | 38 businesses to approach | Chosen because they sell reports, not because they have stuck tickets |
| Partner agreement | `3ETEXVG-partner-agreement.md` | Privacy and exit terms | It says we don't fix anything and never ask for a password. Needs new terms on access, AI, liability and payment, and a lawyer |
| Outreach drafts | `3ETEXVG-outreach-templates.md` | Tone and follow-up rhythm | A new message: these offer a free report |
| Billing harness and tracker (3ETEXVG) | `pilot/` | Cost sums, and a record that takes no money | Per-ticket price, minutes per ticket, accepted or not |
| Desktop companion (PRHP2BQ) | `vintinuum-desktop`, branch `feat/PRHP2BQ-work-companion` | Shows a ticket's steps and result | It runs website checks only. Not needed for the test |
| Shared task and result format (ADJ3HQK) | `vintinuum-api/work-queue.js` | One ticket is one task. It already refuses "done" without a check, and has places for cost, doubt and undo | An "agency accepted" mark. For the test, keep tickets in local files, not on the live server |

**For the test we need only the cost sums, the site check and a hand-made proof page.**

## 6. The cheapest way to find out

### Step 1: practise on planted faults (nobody contacted)

Set up a throwaway WordPress site on the PC using free software. One AI plants 5 realistic faults, including at least 2 on a page-builder page. A different one fixes them without being told the cause.

- **Pass:** at least 4 of 5 fixed, all 5 undo tests work, nothing else changes, and our time averages 84 minutes or less, not counting setup.
- **Fail:** don't offer it to anyone.
- **Cost (estimate):** 5 × $12.80 = about $64 of AI use at list price, plus our time.

### Step 2: ask 10 agencies to pay (needs Vinta's yes)

Have 10 real conversations with agency owners. Show one proof page from step 1 and say: *"Give me a ticket you've been stuck on. It's $299, and you pay only if you approve the fix."* Take on at most 5 tickets.

> **PASS: at least 3 of 10 agencies approve a working fix and pay $299 for it within 4 weeks, and we keep at least 60% of that money after the cost of every ticket we tried, leaving out first-time setup.**
> **FAIL: anything less. We stop and build nothing.**

- Only money received for an approved fix counts. "I'd pay for that" does not.
- **The 60% counts failed tickets too**: our time at $50 an hour, AI use and card fees. **It leaves out first-time setup**, because that is paid once per site. We report the result with setup beside it: 45 minutes of setup per ticket would turn a 60% result into about 43%. With 3 paid out of 4 tried, that allows about 84 minutes per ticket. With 3 out of 5, it allows about 64. If 3 pay but we keep less than 60%, the price or the process is wrong, and we still don't build.
- If we can't get 10 conversations in 4 weeks, that is a fail too. We would report it as "couldn't reach them", not "they don't want it".

**What 3 of 10 can and can't tell us.** These odds cover the 3 sales only, not the 60% rule, which makes a full pass harder. If only 1 agency in 10 would ever buy, we would still get 3 sales about 7% of the time by luck. If 4 in 10 would buy, we would get them about 83% of the time. It is a good filter, not proof of a market.

**Before we build anything, two more things must be true.** At least one of those agencies has paid for another fix on a site we had already set up, since setup only pays off on repeat work. And the 28-day warranty on the paid fixes has ended, with any free repeat work added to our costs and the 60% still met.

**Cold email alone won't do it.** One 2026 study found [0.45% of cold emails got a reply](https://belkins.io/blog/cold-email-response-rates), and another [3.43%](https://mailshake.com/blog/cold-email-response-rate/). At those rates, writing to all 38 on our list would bring about 0 or 1 reply. Start with people Vinta knows and introductions, then phone calls.

**Cost of step 2 (estimate):** 10 talks of 30 minutes plus 5 tickets of 114 minutes is about 15 hours of a person's time. AI use is about $64, and card fees are about $9 per sale.

### What needs Vinta's yes before step 2

1. Contacting anyone, and under whose name.
2. Taking a payment, and into which account.
3. Who reads each fix before it goes out. If that is a hired WordPress developer, it costs money.
4. An agreement that covers repairs, ideally read by a lawyer.

## 7. Is it weak, and what would be stronger?

| Idea | Verdict | Why |
|---|---|---|
| Weekly check alone | **Weak** | Close substitutes cost about $2 a site |
| Whole backlog of small fixes | **Weak to fair** | Crowded, low prices, and our checking time eats the margin |
| Old Option C, $199 a month | **Don't sell** | Loses money at about 10 repairs a month |
| **Stuck tickets at $299, no fix no fee** | **Fair, and the best of these** | AI can save hours, and the buyer risks nothing. But these are the hardest jobs, and a bad run loses money |
| Selling the proof step to agencies that already use AI to code | **Unknown, worth one question** | [53% already use AI to write or debug code](https://www.webpros.com/key-takeaways-from-the-2026-state-of-wordpress-agencies-report/), and someone has to check it. Ask about it in the 10 conversations |

### What could sink the stuck-ticket version

- **Few agencies may have such tickets**, or they may fix them in house.
- **Jobs may go badly in several ways at once.** Failing on 45% of tickets would, by itself, still leave about $94 on a new-site ticket. Failing that often *and* taking twice as long *and* using more AI loses about $145. That is the bad column in section 3.
- **We may break something.** The agency publishes, but it would still blame us. We have no cover or liability terms in place that we know of.
- **Agencies may refuse AI on client code.** We say so up front, and those who mind drop out.
- **Nothing stops a bigger rival from copying it.** FixRunner already has the AI, the people and the customers.

### What happens to the five-partner trial

Leave 28RRHKB on hold. If this plan is approved, the free check becomes a way to open a conversation, not the product. If it is refused, nothing needs undoing.

## Decisions made while writing this

- **Lead with stuck tickets, not the whole backlog.** The cost sums favour them. To reverse it, test the $99 small fix instead.
- **$299 as the test price.** It sits near the low end of a 3-hour Codeable job. It is not live anywhere.
- **Test sales by conversation, not email.** The reply rates make email to 38 businesses meaningless.
- **This plan is on a public GitHub repo**, like the earlier ones, so it names no prospects. Say if you want plans kept private.

## Sources we could not read

[Upwork](https://www.upwork.com/pricing/) and [Fiverr](https://www.fiverr.com/) refused our reader. [Alli AI](https://www.alliai.com/pricing) and [accessiBe](https://www.accessibe.com/pricing) returned a page with no price we could read. [ManageWP](https://managewp.com/pricing/)'s price table came through garbled. None of their prices are used here.
