import { expect, it } from 'vitest'
import { classes, divisionPath, divisionText } from '../seo/division'
import { UI_LANGS } from '../i18n/lang'
import pages from '../seo/pages.json'

it('gives each UFC division a stable URL and localized landing page', () => {
  const categories = pages.ufc.rankings.filter((r) => !r.p4p).map((r) => r.category)
  expect(new Set(classes)).toEqual(new Set(categories))
  expect(new Set(classes.map(divisionPath)).size).toBe(classes.length)
  for (const category of classes) {
    expect(divisionPath(category)).toMatch(/^\/rankings\/[a-z-]+$/)
    for (const lang of UI_LANGS) expect(divisionText(lang, category).description).toContain('15')
  }
})
