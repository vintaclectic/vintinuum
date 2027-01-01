# Website check: client page and trial request form (TCM9SA2)

**Not live.** This is on a branch for Lord Vinta to review. `main` publishes itself, so merging this folder puts the page on vintinuum.com at `/pilot/website-check/`.

```
node server.js                            # preview at http://127.0.0.1:8791, form closed (the default)
WEBSITE_CHECK_INTAKE=on node server.js    # form open, requests saved on this machine
node requests.js                          # read the requests
node requests.js delete WC-1234ABCD       # delete one for good
node build-page.js                        # rebuild index.html after editing template.html or the agreement
node verify-website-check.js [--shots]    # check everything; --shots also redraws the screenshots
```

- **Flag.** Only the exact value `WEBSITE_CHECK_INTAKE=on` opens the form. Without it the server refuses requests and the page says they are not open.
- **Store.** `~/.vintinuum/website-check/requests.jsonl`, readable by the owner only and outside every repo, because this repo is public. `WEBSITE_CHECK_STORE` moves it. No IP address is kept. Nothing is emailed and nothing goes to the training corpus.
- **Consent.** The page shows sections 1 to 9 of `3ETEXVG-partner-agreement.md` word for word. It leaves out the internal status block, one drafting note and the sign-up appendix. Each request records which version of the text was on screen; a page with an older version is asked to reload.
- **Limits.** 20 tries per connection in 15 minutes, 8 KB per request, 500 requests kept.

## To go live (each step needs Lord Vinta's yes)

1. Say who gets the requests and give a contact address. The page has none today, so a person cannot yet ask us to delete a request.
2. In `vintinuum-api`, copy `lib/intake.js` and mount it. Pass the agreement version that `build-page.js` prints:
   `app.use(createIntake({ enabled: isOn(process.env), agreement: '<version>', clientIp: getRequestIP }))`
3. Merge this branch, then set the flag on the brain server. Remove the `noindex` line in `template.html` if search engines should list the page.
