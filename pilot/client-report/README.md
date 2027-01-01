# Client report for the weekly website check (6M8DX2W)

Turns website check JSON into one self-contained HTML report. It writes files and sends nothing.

```
node build-report.js --option A --check this-week.json --previous last-week.json --out report.html
node build-report.js --option B --check site1.json --check site2.json --previous ... --recs recs.json --out report.html
./build-samples.sh                          # rebuild the samples from our demo pages
node verify-client-report.js [--shots]      # check everything; --shots also redraws screenshots and PDFs
```

- **Option A** (1 site): score, what changed, findings ranked by impact with a plain fix, what was checked.
- **Option B** (up to 3 sites): all of that, an overview, a three-item short list, and a recommendation for each finding.
- Option C is refused. It is not part of the pilot.

**Recommendations.** `--recs-template` prints the findings that need one. A model or a person fills in the text and puts its name in `writtenBy`; the report names the writer. Each entry is tied to the exact findings it was written for. If they change, the report uses the standard rulebook (`lib/rules.js`) and prints a note.

**Check JSON** (`vintinuum.site-check/1`): `site{url,name}`, `checkedAt`, `pages[{url,status,error}]`, `checks[{id,label,status:pass|fail|skipped,covers:[rule ids],note}]`, `findings[{type,severity,message,page,where,evidence}]`. A list, or `{results:[...]}`, also works.

**Two honesty rules.** A site that did not open gets no score. A problem that is missing this week counts as fixed only if the same page was opened and the same check ran.

Samples use our own demo pages with example dates. "Last week" is the E52KKCS fixture; "this week" is an edited copy in `fixtures/`.
