const { chromium } = require('/home/vinta/vintinuum-api/node_modules/playwright-core');

const base = new URL(process.env.SITE_URL || 'http://127.0.0.1:18473');
const services = new URL('/services/', base);
const contact = new URL('/contact/', base);
const isContact = url => url.origin === contact.origin &&
  url.pathname.replace(/\/$/, '') === contact.pathname.replace(/\/$/, '');

async function checkWidth(browser, width, height, phone) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: phone,
    hasTouch: phone
  });
  const page = await context.newPage();
  const buttons = page.getByRole('link', { name: 'Request a quote', exact: true });
  let passed = true;
  try {
    await page.goto(services.href);
    const count = await buttons.count();
    console.log(`${width}px: found ${count} quote links`);
    if (count !== 3) return false;

    for (let index = 0; index < count; index++) {
      if (index) await page.goto(services.href);
      const button = buttons.nth(index);
      await button.scrollIntoViewIfNeeded();
      const box = await button.boundingBox();
      if (!box) {
        console.log(`${width}px button ${index + 1}: no visible bounds`);
        passed = false;
        continue;
      }

      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      if (!phone) await page.mouse.move(x, y);
      const hit = await button.evaluate((link, point) => {
        const target = document.elementFromPoint(point.x, point.y);
        return {
          href: link.getAttribute('href'),
          target: target ? target.tagName + '.' + String(target.className) : 'none',
          cursor: target ? getComputedStyle(target).cursor : 'none',
          reachesLink: link.contains(target)
        };
      }, { x, y });

      const navigation = page.waitForURL(isContact, { timeout: 3000 })
        .then(() => true, error => {
          if (error.name !== 'TimeoutError') throw error;
          return false;
        });
      if (phone) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
      const opened = await navigation;
      console.log(`${width}px button ${index + 1}: ${JSON.stringify(hit)} → ${page.url()}`);
      if (!opened || !hit.reachesLink || (!phone && hit.cursor !== 'pointer')) passed = false;
    }
    return passed;
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({
    executablePath: '/home/vinta/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell'
  });
  try {
    const results = await Promise.all([
      checkWidth(browser, 1440, 900, false),
      checkWidth(browser, 390, 844, true)
    ]);
    process.exitCode = results.every(Boolean) ? 0 : 1;
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 2;
});
