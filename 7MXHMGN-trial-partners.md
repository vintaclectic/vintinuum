# Website check: possible trial partners

38 businesses, ranked, with a top 10. Research only: **nobody was contacted**, no form was filled in, and nothing is live.
The full list is `pilot/trial-partners/trial-partners.csv`.

## Who we looked for

The pilot packet (JBWN3K5) asks for small web agencies and independent maintainers who *already spend time on maintenance reports*.
A published care plan with a monthly report is public proof of that, so every business here sells website upkeep,
21 promise clients a regular report, and 15 list broken-link, page or accessibility checks.

## Top 10

| # | Business | City | Why it fits | Visible issue on its own site | Source |
|---|---|---|---|---|---|
| 1 | [Reno Web Designer](https://renowebdesigner.com/) | Reno, NV | Already sells a monthly maintenance report and broken-link repair, for a large number of sites | 11 of 88 pictures on the home page have no text description, and the page blocks zooming on phones | [plan page](https://renowebdesigner.com/website-care-plans/) · [contact](https://renowebdesigner.com/request-quote/) |
| 2 | [Bonaventure Design](https://www.bonaventuredesign.com/) | Elizabethtown, KY | Small studio whose plans promise a monthly report plus speed and broken-link checks: the same work our check does | None obvious | [plan page](https://www.bonaventuredesign.com/website-care-plans/) · [contact](https://www.bonaventuredesign.com/contact-us/) |
| 3 | [Studio C](https://www.studio-c.co/) | Gibsonia, PA (Pittsburgh) | Sends a monthly "what changed" note and scans for broken links only once a quarter; ours is weekly | None obvious | [plan page](https://www.studio-c.co/services/website-maintenance-plans) · [contact](https://www.studio-c.co/contact) |
| 4 | [WebCami](https://webcami.com/) | Seattle, WA | Owner-run, writes as "I", shows 200 sites on care plans; monthly reporting is a paid step up, so reports already have a price | None obvious | [plan page](https://webcami.com/services/care-plans/) · [contact](https://webcami.com/contact/) |
| 5 | [CKreative Digital](https://ckreativedigital.com/) | Stow, OH | A client review calls it a solo operator; plans list monthly reports and broken-link scans, quarterly to monthly by tier | None obvious | [plan page](https://ckreativedigital.com/website-management/) · [contact](https://ckreativedigital.com/contact/) |
| 6 | [515Hosting & Web Design](https://www.515hosting.com/) | Near Des Moines, IA | Freelancer who sends a monthly report, publishes an example of it, and checks links by hand | A notice covers the home page on arrival, with the cookie box on top of it; the footer still says 2025 | [plan page](https://www.515hosting.com/wordpress-maintenance/) · [contact](https://www.515hosting.com/contact/) |
| 7 | [Innovative Global Vision (IGV)](https://www.igvinc.com/) | Macedonia, OH | Maintenance plans list broken-link monitoring and monthly reporting; also sells quarterly accessibility checks | On a phone the chat greeting covers the cookie buttons | [plan page](https://www.igvinc.com/wordpress-maintenance-support/) · [contact](https://www.igvinc.com/contact/) |
| 8 | [ProWeb365](https://proweb365.com/) | Roseville, MN | Every plan has a monthly report; broken-link and SEO checks start at the middle tier | None obvious | [plan page](https://proweb365.com/website-maintenance/) · [contact](https://proweb365.com/contact-us/) |
| 9 | [Your WP Guy](https://ishouldbeyourwpguy.com/) | Atlanta, GA and Orlando, FL | Looks after 105+ sites and sends each a monthly health report. Maintenance is the whole business, so it may have its own tools | None obvious | [plan page](https://ishouldbeyourwpguy.com/website-maintenance-packages/) · [contact](https://ishouldbeyourwpguy.com/services/) |
| 10 | [Cyber Graphics](https://cybergraphics.us/) | West Palm Beach, FL | Monthly health report in the lowest plan, broken-link checks in the highest | None obvious | [plan page](https://cybergraphics.us/website-maintenance/) · [contact](https://cybergraphics.us/contact/) |

Next in line: [Critz Sites](https://critzsites.com/), [Temaco Web Design](https://www.temaco.net/), [Dirigible Studio](https://dirigiblestudio.com/).

## Before anyone is approached

- **Price is the first thing to test.** Option B is $99 for 3 sites, so $33 a site. Option A is $49 for one. WebCami charges its own clients from $40 a site, CKreative from $29 and 515Hosting from $28. For them the check only pays on their higher plans, or as time saved.
- **Many already have a reporting tool.** Their pages promise reports but do not say how long those take to make. Week 0 of the trial (watching how they work today) is what answers that.
- **515Hosting: wait.** Its home page shows an undated notice about a possible security incident at a supplier.
- **Your WP Guy and Setmysite** do nothing but maintenance. They could be strong partners or competitors.
- Contacting anyone is still your decision. The list does not start it.

## How the ranking works

| Points | For |
|---|---|
| 3 | Promises clients a regular report |
| 2 | Lists broken-link, page or accessibility checks |
| 2 | States it looks after 50 or more sites |
| 2 | States it is small, solo or owner-run |
| 1 | Has an issue anyone can see on its own site |
| −2 | Has a reason to wait |

Ties go to the higher published price, because that leaves more room for ours. The points are a judgment call, in `build-list.js`.

## How the list was built

1. 31 web searches for small studios with maintenance plans, across US regions. They gave 60 addresses to look at.
2. One look at each address: its maintenance page, home page and contact page. Reads only, at most one request a second to a site, robots.txt obeyed.
3. 45 that looked suitable were opened in a browser at desktop and phone size. Anything that looked wrong on a phone was opened again fresh, and two apparent faults that were not real were dropped.
4. 38 stayed. Dropped: dead addresses, hosting companies, a studio that has merged, one that is relaunching, and businesses that no longer sell upkeep or are too large.

The full website check was **not** run on any of these sites, because their owners have not agreed to one. "None obvious" means only that.
The CSV holds business details only: no people's names, email addresses or phone numbers.

Check it: `node pilot/trial-partners/verify-list.js`, or add `--live` to open every source and confirm our quotes are still there.
Prices and plans were read on 2027-01-01 (UTC) and can change.
