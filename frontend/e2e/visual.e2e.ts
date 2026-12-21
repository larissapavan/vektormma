import { expect, test } from '@playwright/test'

for (const width of [360, 1366]) {
  for (const scheme of ['light', 'dark'] as const) {
    test('home shortcuts ' + width + ' ' + scheme, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.addInitScript(
        ([key, value]) => localStorage.setItem(key, value),
        ['ufc-predictor:theme-v2', scheme],
      )
      await page.route(/googlesyndication|doubleclick|adtrafficquality|googleads/, (route) => route.abort())
      await page.goto('/en')
      const shortcuts = page.locator('.home-tools')
      await expect(shortcuts).toBeVisible()
      await page.evaluate('document.fonts.ready.then(() => true)')
      if (width === 360) {
        await expect(shortcuts.locator('a')).toContainText([
          'Fight Night',
          'Schedule',
          'Results',
          'Rankings',
          'Explore',
          'By country',
        ])
      }
      await expect(shortcuts).toHaveScreenshot('shortcuts-' + scheme + '-' + width + '.png', {
        animations: 'disabled',
        // Local Chromium and CI headless shell render the six mobile labels
        // differently (up to 639 pixels on a 328 × 136 image).
        ...(width === 360 ? { maxDiffPixels: 650 } : { maxDiffPixelRatio: 0.012 }),
        threshold: 0.25,
      })
    })
  }
}

for (const [route, width] of [
  ['rankings', 768],
  ['explore', 1920],
  ['track-record', 390],
  ['events', 1440],
  ['predictor', 820],
  ['changelog', 360],
  ['fighters', 1280],
  ['head-to-head', 1024],
] as const) {
  test('navigation and page bounds on ' + route, async ({ page }) => {
    await page.setViewportSize({ width, height: 920 })
    await page.addInitScript(() => localStorage.setItem('ufc-predictor:theme-v2', 'light'))
    await page.route(/googlesyndication|doubleclick|adtrafficquality|googleads/, (r) => r.abort())
    await page.goto('/en/' + route)
    const header = page.locator('header.masthead')
    await expect(header).toBeVisible()
    await page.evaluate('document.fonts.ready.then(() => true)')
    await expect(header).toHaveScreenshot(route + '-header.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.022,
      threshold: 0.25,
    })
    expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true)
    if (route === 'changelog') {
      await expect(page.locator('article section')).toHaveCount(4)
      await page
        .getByRole('link', { name: /Model Lab/ })
        .first()
        .click()
      await expect(page).toHaveURL(/track-record/)
    }
  })
}

for (const scheme of ['dark', 'light'] as const) {
  test('preferences and filters stay aligned in ' + scheme, async ({ page }) => {
    await page.addInitScript(theme => localStorage.setItem('ufc-predictor:theme-v2', theme), scheme)
    await page.route(/googlesyndication|doubleclick|adtrafficquality|googleads/, r => r.abort())
    await page.goto('/en/mma')
    await page.locator('.preferences > summary').click()
    const fields = page.locator('.library-fields select')
    await expect(fields).toHaveCount(5)
    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate('document.fonts.ready.then(() => true)')
      const tops = await fields.evaluateAll(nodes => nodes.map(node => Math.round(node.getBoundingClientRect().top)))
      expect(new Set(tops).size).toEqual(width === 360 ? 5 : 1)
      expect(await page.evaluate('document.documentElement.scrollWidth <= innerWidth')).toBe(true)
    }
  })
}

test('first visit keeps Portuguese canonical without a saved locale', async ({ page }) => {
  await page.goto('/athlete/alex-pereira')
  await expect(page.locator('header.masthead')).toBeVisible()
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href','https://www.vektormma.com/athlete/alex-pereira')
})
