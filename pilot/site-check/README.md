# Website check on real sites (7VN2CYS)

Branch only: `pilot/7VN2CYS-site-check`. Not merged, not deployed.

```
node pilot/site-check/check.js --all                 # every site in sites.owned.json
node pilot/site-check/check.js --site vintinuum      # one site
node pilot/site-check/verify-site-check.js           # local test servers + saved results
node pilot/site-check/verify-site-check.js --live    # also runs the real check now (about 7 minutes)
```

No dependencies, Node 22. One JSON file per site in `results/<UTC date>/`.

## What it promises

- GET and HEAD only. No forms, no logins. Login, account, API and action addresses are never opened.
- One request at a time, and a full second of rest after each, across all sites in a run. Redirects and retries count.
- robots.txt is read first on every origin and obeyed. If it cannot be read, nothing else is.
- Only hosts listed in the site's `scope`. Links to other websites are counted, never visited.
- Certificates are always verified.

It reads 5 pages per site in full and asks whether up to 150 more addresses exist. It does not run page scripts.

## Result format (`schema: "site-check/1"`), for the report (6M8DX2W)

| Field | Meaning |
|---|---|
| `site` | `id`, `name`, `start`, `finalUrl` |
| `status` | `completed`, `unreachable`, `error_page`, `refused`, `blocked_by_robots`, `redirects_off_site`, `not_a_web_page`, `unreadable` |
| `score` | 0 to 100. `null` means not graded: show "not checked", never 0 or 100 |
| `summary` | number of confirmed finding types: `high`, `medium`, `low`; plus `unconfirmed` |
| `findings[]` | sorted by impact. `id` (stable: compare weeks by it), `category`, `severity`, `title`, `why`, `fix`, `confidence`, `count`, `instances[]` (first 200: `page`, `evidence`, `line`) |
| `confidence` | `confirmed`, or `needs_browser_check` when scripts may add the missing part. The second kind costs no points |
| `pages[]` | pages read in full, with size, response time and title |
| `links` | how many were found, checked and broken, and which other hosts are linked |
| `notChecked[]` | `what` and `why`, ready to print |
| `tls`, `redirects`, `robots`, `requests[]` | the technical record |

Score: 100, minus 15 per high finding type, 6 per medium, 2 per low. An unreachable site scores 0.
The weights are a judgment call, in `WEIGHT` in `check.js`.

**Escape `evidence`, `title` of pages and every URL before putting them in HTML.** They come from the checked site.

**Making a report.** The report card was built with its own input shape. `report-input.js` converts to it:

```
node pilot/site-check/report-input.js pilot/site-check/results/2027-01-01/vintinuum.json > site.json
node pilot/client-report/build-report.js --option A --check site.json --out report.html
```

The report computes its own score. It has no rule yet for missing files, blocked zoom or missing pages that answer 200,
so those print our title with its generic text.

## What broke on real pages, and the fix

The old fixture script (`scripts/run-site-health-workflow.js`) read a local file. On these sites:

| Seen on | Problem | Now |
|---|---|---|
| all | no fetching at all; "broken" meant the address contained `.test` | real requests, a bad HEAD is confirmed with GET |
| api.vintaclectic.com | 0 broken links reported; 4 pages and 4 files answer 404 | found |
| vintinuum.com | "no headings" reported; the h1 has tags inside it | real HTML reader |
| api.vintaclectic.com, vintinuum.com | every page over 50 KB unpacked called large, though they download as 70 KB and 16 KB | judged by download size |
| vintaclectic.com | redirects to www | followed by hand, each hop checked against scope |
| vintaclectic.com | two `User-agent: *` blocks in robots.txt (Cloudflare adds one) | merged, so the site's own `Disallow: /search` holds |
| dirrm.vintinuum.com | certificate is for another name | reported as a finding |
| world.html, mind.html | mostly script, little text | text findings marked `needs_browser_check` |
| local test | a page of unclosed tags took 10 s to read | nesting capped at 512, as browsers do |
| vintinuum.com, api.vintaclectic.com | first run stopped at 40 addresses and missed 95 and 70 | limit is 150 |

Very large pages, endless slow answers, dropped connections, bot walls and pages that answer 200 for missing
addresses did not occur on these sites. They are handled and tested against local servers.

## Site choice

`dirhaven.com` is left out because the card puts DirHaven out of scope. The LLM Observatory has no GitHub Pages
site (the account's Pages sites are medaled-legal, RepoRadar, vintinuum, vintinuum-built), so RepoRadar stands in.
