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
          'Fight Night', 'Schedule', 'Results', 'Rankings', 'Explore', 'By country',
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
