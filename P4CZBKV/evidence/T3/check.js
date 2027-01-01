const assert = require('node:assert/strict');
const { chromium } = require('/home/vinta/vintinuum-api/node_modules/playwright-core');

const origin = process.env.SITE_URL || 'http://127.0.0.1:18473';

async function check() {
  const browser = await chromium.launch({
    executablePath: '/home/vinta/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell',
  });
  try {
    const page = await browser.newPage();
    const projectsSeen = new Set();
    let response = await page.goto(new URL('/projects/', origin).href);
    for (const [index, expectedCount] of [6, 6, 2].entries()) {
      const heading = (await page.locator('main h1').first().textContent()).trim();
      const cards = await page.locator('main .project-card a').evaluateAll(
        links => links.map(link => ({ url: link.href, title: link.querySelector('h3').textContent.trim() })),
      );
      console.log(`Page ${index + 1}: HTTP ${response.status()}, ${heading}, ${cards.length} projects (${page.url()})`);
      for (const card of cards) console.log(`  ${card.title}: ${card.url}`);
      assert.equal(response.status(), 200);
      assert.equal(heading, 'Projects');
      assert.equal(cards.length, expectedCount);
      for (const { url } of cards) {
        assert.ok(!projectsSeen.has(url), `Project shown twice: ${url}`);
        projectsSeen.add(url);
      }

      const nextLink = page.locator('main a.next.page-numbers');
      if (index < 2) {
        [response] = await Promise.all([
          page.waitForNavigation({ waitUntil: 'load' }),
          nextLink.click(),
        ]);
      } else {
        assert.equal(await nextLink.count(), 0);
        assert.deepEqual(cards.map(card => card.title).sort(), [
          'Loft bedroom wardrobes',
          'Reception desk, Calder Studio',
        ]);
        for (const { url } of cards) {
          const detailPage = await browser.newPage();
          const detail = await detailPage.goto(url);
          console.log(`  Project detail: HTTP ${detail.status()} (${detailPage.url()})`);
          assert.equal(detail.status(), 200);
          assert.equal(detailPage.url(), url);
          await detailPage.close();
        }
      }
    }
    assert.equal(projectsSeen.size, 14);
  } finally {
    await browser.close();
  }
}

check().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
