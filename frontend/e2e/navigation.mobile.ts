import { expect, test } from '@playwright/test'

for (const prefix of ['', '/en', '/fr', '/es']) {
  test('mobile navigation ' + (prefix || '/pt'), async ({ page }) => {
    await page.route(/googlesyndication|doubleclick|adtrafficquality|googleads/, r => r.abort())
    await page.goto(prefix + '/changelog')
    await expect(page.locator('article section')).toHaveCount(4)
    await page.evaluate(() => document.fonts.ready.then(() => true))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.getByRole('link', { name: /Model Lab/ }).first().tap()
    await expect(page).toHaveURL(/track-record/)
    await page.goBack()
    await expect(page.locator('article section')).toHaveCount(4)
  })
}
