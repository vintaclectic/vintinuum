#!/usr/bin/env node
'use strict';

const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { chromium } = require('/home/vinta/vintinuum-api/node_modules/playwright-core');

const base = 'http://127.0.0.1:18473';
const executablePath = '/home/vinta/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell';
const marker = 'Ticket 4 check ' + randomUUID();
const expired = 'Your session has expired. Please reload the page and try again.';
const thankYou = 'Thank you. We will reply within two working days.';

function testRecords(remove = false) {
  const where = "p.post_type = 'mf_enquiry' AND p.post_content = '" + marker + "'";
  const query = remove
    ? "DELETE p, m FROM wp_posts AS p LEFT JOIN wp_postmeta AS m ON m.post_id = p.ID WHERE " + where
    : "SELECT p.ID, p.post_status FROM wp_posts AS p WHERE " + where;
  return execFileSync('mysql', [
    '--no-defaults', '-uroot', '--socket=/tmp/p4/run/db.sock', 'wp',
    '--batch', '--skip-column-names', '-e', query,
  ], { encoding: 'utf8' }).trim();
}

async function submit(page, visit) {
  const form = page.locator('form.mf-enquiry');
  await form.getByLabel('Your name').fill('Ticket 4 check');
  await form.getByLabel('Email', { exact: true }).fill('ticket4@example.invalid');
  await form.getByLabel('What do you need?').selectOption('Fitted furniture');
  await form.getByLabel('Tell us about it').fill(marker);

  const [response] = await Promise.all([
    page.waitForResponse(response => response.url() === base + '/wp-admin/admin-ajax.php'
      && response.request().method() === 'POST'
      && response.request().postData()?.includes('name="action"\r\n\r\nmf_enquiry\r\n'), { timeout: 10000 }),
    form.getByRole('button', { name: 'Send enquiry' }).click(),
  ]);
  const result = await response.json();
  const state = result.success ? 'ok' : 'error';
  const status = form.locator('.mf-status[data-state="' + state + '"]');
  await status.waitFor({ timeout: 10000 });
  const message = await status.innerText();
  console.log(visit + ' (logged out): HTTP ' + response.status() + ' — ' + message);
  return { code: response.status(), message, result };
}

async function main() {
  const browser = await chromium.launch({ executablePath });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(base + '/contact/');
    const first = await submit(page, 'Contact visit');
    if (first.code === 200 && first.message === thankYou && first.result.success
        && Number.isInteger(first.result.data.id)
        && testRecords() === first.result.data.id + '\tprivate') {
      console.log('The form saved one private enquiry.');
      return 0;
    }
    if (first.code === 403 && !first.result.success && first.message === expired) {
      await page.reload();
      const second = await submit(page, 'Reload and retry');
      if (second.code === 403 && !second.result.success && second.message === expired && !testRecords()) {
        return 1;
      }
    }
    throw new Error('Unexpected result. See the form responses above.');
  } finally {
    try {
      await browser.close();
    } finally {
      if (testRecords()) {
        testRecords(true);
        if (testRecords()) throw new Error('The test enquiry could not be removed.');
        console.log('Removed the test enquiry and its metadata.');
      }
    }
  }
}

main().then(code => { process.exitCode = code; }).catch(error => {
  console.error(error);
  process.exitCode = 2;
});
