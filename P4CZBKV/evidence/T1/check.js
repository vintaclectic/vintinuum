#!/usr/bin/env node
const { chromium } = require('/home/vinta/vintinuum-api/node_modules/playwright-core')

const baseURL = process.env.TICKET_SITE_URL || 'http://127.0.0.1:18473'
const executablePath = '/home/vinta/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell'
const viewports = [
  { name: 'Desktop', width: 1280, height: 900, mobile: false },
  { name: 'Phone', width: 375, height: 780, mobile: true },
]

async function check(browser, { name, width, height, mobile }) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
  })
  try {
    const page = await context.newPage()
    const response = await page.goto(new URL('/', baseURL).href, { waitUntil: 'load' })
    if (!response?.ok()) throw new Error(`Home returned HTTP ${response?.status()}`)
    const button = page.getByRole('link', { name: 'See recent work', exact: true })
    const heading = page.getByRole('heading', { name: 'Recent projects', exact: true })
    await heading.waitFor({ state: 'visible' })
    await button.scrollIntoViewIfNeeded()
    const beforeY = await page.evaluate(() => Math.round(window.scrollY))
    if (mobile) await button.tap()
    else await button.click()

    const deadline = Date.now() + 4000
    let observed
    let passed
    do {
      const position = await heading.evaluate(element => {
        const rect = element.getBoundingClientRect()
        return {
          hash: location.hash,
          scrollY: Math.round(window.scrollY),
          headingTop: Math.round(rect.top),
          headingBottom: Math.round(rect.bottom),
          viewportHeight: window.innerHeight,
        }
      })
      observed = position
      passed = position.hash === '#recent-work' &&
        position.scrollY > beforeY &&
        position.headingTop >= 0 && position.headingBottom <= position.viewportHeight
      if (passed) break
      await new Promise(resolve => setTimeout(resolve, 100))
    } while (Date.now() < deadline)

    console.log(name, JSON.stringify({ beforeY, ...observed, passed }))
    return passed
  } finally {
    await context.close()
  }
}

async function main() {
  const browser = await chromium.launch({ executablePath })
  try {
    const results = []
    for (const viewport of viewports) results.push(await check(browser, viewport))
    process.exitCode = results.every(Boolean) ? 0 : 1
  } finally {
    await browser.close()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 2
})
