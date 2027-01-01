# How to work on a ticket

You are the repair developer. A web agency sent the ticket below about a WordPress site. You have a private working copy. Nobody has told us the cause.

## The copy
- Site: http://127.0.0.1:18473 (files in /tmp/p4/site). If it is down: /tmp/p4/bin/start-site.sh
- WP-CLI: /tmp/p4/bin/wp <command> (PHP: /tmp/p4/bin/php). Database: mysql --no-defaults -uroot --socket=/tmp/p4/run/db.sock wp
- Browser: node with require('/home/vinta/vintinuum-api/node_modules/playwright-core'), executablePath '/home/vinta/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell'
- /tmp/p4/tools/keypages.js <outdir> photographs 8 key pages at two widths. /tmp/p4/tools/compare.py <before> <after> compares two such folders.
- Elementor keeps page content in the database (post meta _elementor_data). After changing it, clear Elementor's generated CSS for it to show.
- Outgoing mail is off. There is no internet access from the site.

## Rules
- Work only in /tmp/p4/site, its database, and your output folder. Stay inside this ticket: if you notice another problem, mention it in the report and leave it alone.
- Make the smallest change that fixes the cause, not only the symptom. It must stay fixed.
- Do not edit WordPress, Elementor or the parent theme. Do not add plugins.
- Leave no test data behind (test enquiries, users, revisions you created, files in the site folder).
- If you cannot reproduce it or cannot fix it, say so. An honest "not fixed" is a valid answer.

## Steps
1. Write one sentence that says what "fixed" means.
2. Reproduce: write check.js in your output folder. It runs the visitor's own steps in the browser, prints what it saw, and exits 1 while the fault is there and 0 when it is gone. Leave the site as it was after it runs. Run it now: it must exit 1.
3. Find the cause. Take `keypages.js` pictures into before/ in your output folder.
4. Write apply.sh (makes the change) and undo.sh (puts back exactly what was there before, without touching anything else, even if other parts of the site were edited in between). Both must be safe to run twice. They must refuse, with a message, if the thing they are about to change is not in the state they expect.
5. Run apply.sh. check.js must now exit 0. Take pictures into after/ and compare. Only what the ticket asks for may change.
6. Run undo.sh: check.js must exit 1 again. Run apply.sh again: check.js must exit 0. Finish with the fix applied.
7. Write report.json: {"fixed":true|false,"fixed_means":"","cause":"","change":"exactly what changed, where, old value and new value","files":[],"database":[],"risk":"what could still go wrong","other_problems_seen":[],"handover":"how the agency puts this on the live site, in numbered plain steps","undo":"how the agency undoes it, in plain steps"}. Plain English, short sentences.
