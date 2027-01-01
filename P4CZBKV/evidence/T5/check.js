#!/usr/bin/env node
const { chromium } = require('/home/vinta/vintinuum-api/node_modules/playwright-core');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const base = 'http://127.0.0.1:18473';
const wp = '/tmp/p4/bin/wp';
const options = { encoding: 'utf8' };
const routes = ['/', '/services/', '/about/', '/projects/', '/projects/page/2/',
  '/project/oak-staircase-lower-hall/', '/journal/', '/contact/'];

async function main() {
  const browser = await chromium.launch({
    executablePath: '/home/vinta/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell',
  });
  let session;
  try {
    const page = await browser.newPage();
    const observed = {};
    const read = selector => page.locator(selector).evaluate(root => ({
      text: root.innerText,
      address: root.querySelector('.sd-address')?.innerText,
      phone: root.querySelector('.sd-phone a')?.innerText,
      phoneLink: root.querySelector('.sd-phone a')?.getAttribute('href'),
      email: root.querySelector('.sd-email a')?.innerText,
      emailLink: root.querySelector('.sd-email a')?.getAttribute('href'),
      hours: [...root.querySelectorAll('.sd-hours div')].map(row =>
        row.querySelector('dt').innerText + ': ' + row.querySelector('dd').innerText
      ).join('\n'),
      mapLink: root.querySelector('.sd-map a')?.getAttribute('href'),
      note: root.querySelector('.sd-note')?.innerText,
    }), undefined, { timeout: 5000 });
    const visit = async route => {
      const response = await page.goto(base + route);
      if (!response.ok()) throw new Error(`${route} returned ${response.status()}`);
    };

    await visit('/');
    observed['/ footer'] = await read('footer .studio-details');
    await page.getByRole('link', { name: 'Contact', exact: true }).first().click();
    await page.getByRole('heading', { name: 'Find us', exact: true }).waitFor();
    observed['Contact / Find us'] = await read('#find-us .studio-details');
    observed['/contact/ footer'] = await read('footer .studio-details');
    for (const route of routes.slice(1, -1)) {
      await visit(route);
      observed[route + ' footer'] = await read('footer .studio-details');
    }

    session = JSON.parse(execFileSync(wp, ['eval', `
      $user = get_user_by('login', 'studio');
      if (!$user || !user_can($user, 'manage_options')) {
        throw new RuntimeException('The local studio administrator is unavailable.');
      }
      $expires = time() + 120;
      $token = WP_Session_Tokens::get_instance($user->ID)->create($expires);
      echo wp_json_encode([
        'id' => $user->ID, 'token' => $token, 'cookies' => [
          ['name' => AUTH_COOKIE, 'path' => ADMIN_COOKIE_PATH,
           'value' => wp_generate_auth_cookie($user->ID, $expires, 'auth', $token)],
          ['name' => LOGGED_IN_COOKIE, 'path' => SITECOOKIEPATH,
           'value' => wp_generate_auth_cookie($user->ID, $expires, 'logged_in', $token)]
        ]
      ]);
    `], options));

    await page.context().addCookies(session.cookies.map(cookie => ({
      ...cookie, domain: new URL(base).hostname, httpOnly: true,
    })));
    await visit('/wp-admin/options-general.php?page=mf-studio-details');
    if (!page.url().includes('page=mf-studio-details')) {
      throw new Error('Studio details redirected to ' + page.url());
    }
    await page.getByRole('heading', { name: 'Studio details', exact: true }).waitFor({ timeout: 5000 });
    const admin = {};
    for (const key of ['address', 'phone', 'email', 'hours', 'map_url', 'note']) {
      admin[key] = (await page.locator(`[name="mf_sd[${key}]"]`).inputValue()).trim();
    }
    console.log(JSON.stringify({ public: observed, admin }, null, 2));

    const expected = JSON.parse(fs.readFileSync(path.join(__dirname, 'expected.json'), 'utf8'));
    const passed = Object.keys(expected).every(key => admin[key] === expected[key])
      && Object.values(observed).every(section =>
        ['address', 'phone', 'email', 'hours', 'note'].every(key => section[key] === expected[key])
        && section.phoneLink === 'tel:' + expected.phone.replace(/[^+\d]/g, '')
        && section.emailLink === 'mailto:' + expected.email
        && section.mapLink === expected.map_url
      );
    console.log(passed ? 'PASS: Studio details match on public pages and in Settings.' :
      'FAIL: Studio details are missing or differ from the expected values.');
    return passed ? 0 : 1;
  } finally {
    try {
      if (session) {
        const token = JSON.stringify(session.token);
        execFileSync(wp, ['eval', `WP_Session_Tokens::get_instance(${session.id})->destroy(${token});`], options);
      }
    } finally {
      await browser.close();
    }
  }
}
main().then(code => { process.exitCode = code; }).catch(error => {
  console.error(error.message);
  process.exitCode = 2;
});
