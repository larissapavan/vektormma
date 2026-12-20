import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

for (const route of ['head-to-head', 'track-record']) {
  test('accessible performance report at mobile width on ' + route, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 850 })
    await page.route(/googlesyndication|doubleclick|adtrafficquality|googleads/, (r) => r.abort())
    await page.route('**/performance-index.json', (r) =>
      r.fulfill({
        json: Object.fromEntries(
          ['One', 'Two', 'Three', 'Four'].map((name, i) => [
            name,
            [50 + i, [55, 50, 44, 52, 65, 40], ['01', '02', '03'].map((day) => ['2026-01-' + day, 'Opponent', 45, 55])],
          ]),
        ),
      }),
    )
    if (route === 'track-record') await page.route('**/api/track-record*', (r) => r.fulfill({status: 404, json: {detail: 'Offline'}}))
    await page.goto('/en/' + route)
    const panel = page.locator('.vx-performance').first()
    await panel.locator('summary').first().click()
    if (route === 'head-to-head') {
      for (const [i, label] of ['One', 'Two', 'Three', 'Four'].entries())
        await panel.locator('select').nth(i).selectOption({ label })
      await expect(panel.locator('table').first().locator('thead th')).toHaveCount(5)
      await panel.locator('details summary').first().click()
      await expect(panel.locator('meter:visible')).toHaveCount(6)
    }
    await expect(panel.locator('table').first()).toBeVisible()
    expect(await page.evaluate('document.documentElement.scrollWidth <= innerWidth')).toBe(true)
    const { violations } = await new AxeBuilder({ page })
      .include('.vx-performance')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(violations.map((v) => v.id)).toEqual([])
  })
}
