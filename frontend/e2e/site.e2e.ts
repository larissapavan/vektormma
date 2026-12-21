import { readFileSync } from 'node:fs'

import AxeBuilder from '@axe-core/playwright'
import { devices, expect, test, type Page } from '@playwright/test'

const LANGUAGE_KEY = 'ufc-predictor:language'
const SITE = 'https://www.vektormma.com'

const seo = JSON.parse(readFileSync(new URL('../src/seo/athletes.json', import.meta.url), 'utf8')) as { athletes: Array<{ name: string; slug: string }> }
const athlete = seo.athletes[0]

// The ad network is not what is being tested, and its scripts make a run slow and flaky.
async function blockAds(page: Page) {
  await page.route(/googlesyndication|doubleclick|adtrafficquality|googleads/, (route) => route.abort())
}

test.describe('the HTML a crawler gets, before any script runs', () => {
  test('an English page says so, and names itself and its siblings', async ({ request }) => {
    const html = await (await request.get('/en/fighters')).text()
    expect(html).toContain('<html lang="en-US"')
    expect(html).toContain(`<link rel="canonical" href="${SITE}/en/fighters" />`)
    expect(html.match(/<link rel="alternate" hreflang=/g)).toHaveLength(5)
    expect(html).toContain('hreflang="x-default"')
  })

  test('an athlete page carries its structured data and its own text', async ({ request }) => {
    const html = await (await request.get(`/athlete/${athlete.slug}`)).text()
    const blocks = [...html.matchAll(/<script type="application\/ld\+json" data-page-ld="[^"]*">(.*?)<\/script>/g)].map((match) => JSON.parse(match[1]) as { '@type': string; name?: string })
    expect(blocks.map((block) => block['@type']).sort()).toEqual(['BreadcrumbList', 'Person'])
    expect(blocks.find((block) => block['@type'] === 'Person')?.name).toBe(athlete.name)
    expect(html).toContain(`<h1>${athlete.name}</h1>`)
  })

  test('the sitemap lists every language of a page', async ({ request }) => {
    const xml = await (await request.get('/sitemap.xml')).text()
    expect(xml).toContain(`<loc>${SITE}/fr/athlete/${athlete.slug}</loc>`)
    expect(xml).toContain('hreflang="es-419"')
  })
})

test.describe('languages', () => {
  test.use({ locale: 'pt-BR' })

  test('switching language changes the address, and the back button returns', async ({ page }) => {
    await blockAds(page)
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')

    await page.getByRole('button', { name: /idioma|language/i }).first().click()
    await page.getByRole('button', { name: 'EN', exact: true }).click()
    await expect(page).toHaveURL(/\/en\/?$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE}/en`)

    await page.goBack()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
  })

  test('a visitor who chose French is sent to the French address, keeping the query and the hash', async ({ page }) => {
    await blockAds(page)
    await page.addInitScript(`window.localStorage.setItem('${LANGUAGE_KEY}', 'fr-FR')`)
    await page.goto('/fighters?q=pereira#top')
    await expect(page).toHaveURL(/\/fr\/fighters\?q=pereira#top$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr-FR')
  })
})

test.describe('mobile home navigation', () => {
  test.use({ viewport: devices['Pixel 7'].viewport, isMobile: true, hasTouch: true, locale: 'pt-BR' })

  test('answers the daily MMA quiz and opens the full event card without signing in', async ({ page }) => {
    await blockAds(page)
    await page.clock.setFixedTime(new Date('2026-12-17T15:00:00Z'))
    await page.goto('/')
    await page.getByText('Quiz do dia', { exact: true }).tap()
    const quiz = page.getByRole('region', { name: 'Quiz diário de MMA' })
    const card = quiz.getByRole('link', { name: 'Ver card completo' })
    const choice = quiz.getByRole('button').first()
    const question = await quiz.locator('p').first().innerText()
    await expect(card).toHaveCount(0)
    await choice.tap()
    await expect(quiz.getByRole('status')).toContainText(/Você (acertou|errou)/)
    await expect(choice).toBeDisabled()
    const path = await card.getAttribute('href')
    expect(path).toMatch(/^\/events\/ufc-\d+-/)
    await page.reload()
    await page.getByText('Quiz do dia', { exact: true }).tap()
    await expect(quiz.getByRole('status')).toContainText(/Você (acertou|errou)/)
    await card.tap()
    await expect(page).toHaveURL(path!)

    await page.clock.setFixedTime(new Date('2026-12-18T15:00:00Z'))
    await page.goto('/')
    await page.getByText('Quiz do dia', { exact: true }).tap()
    await expect(quiz.locator('p').first()).not.toHaveText(question)
    await expect(choice).toBeEnabled()
    await expect(card).toHaveCount(0)
  })

  test('opens quick search from the magnifying glass and links to an athlete, card and organization', async ({ page }) => {
    await blockAds(page)
    await page.route('**/profiles.json', (route) => route.fulfill({
      json: { [athlete.slug]: { names: { ufc: athlete.name }, photo: null } },
    }))
    await page.route('**/api/mma/search?*', (route) => {
      const q = new URL(route.request().url()).searchParams.get('q')
      const items = [
        { kind: 'fighter', org: 'ufc', name: athlete.name, path: '/fighters?fighter=' + encodeURIComponent(athlete.name) },
        { kind: 'event', org: 'ufc', name: 'UFC 900: Alpha vs. Beta', path: '/events/ufc-900-alpha-vs-beta' },
      ]
      return route.fulfill({ json: { items: items.filter((item) => q && item.name.startsWith(q)) } })
    })
    await page.goto('/')
    const button = page.getByRole('button', { name: 'Busca rápida' })
    await expect(button.locator('svg')).toBeVisible()
    await expect(button.getByText('Buscar', { exact: true })).toBeHidden()
    await button.tap()
    const search = page.getByRole('searchbox', { name: 'Buscar lutador, card ou organização' })
    await expect(search).toBeFocused()

    await search.fill(athlete.name)
    await expect(page.getByRole('link', { name: new RegExp(athlete.name) })).toHaveAttribute('href', '/fighters/' + athlete.slug)
    await search.fill('UFC 900')
    await expect(page.getByRole('link', { name: /UFC 900: Alpha vs. Beta/ })).toHaveAttribute('href', '/events/ufc-900-alpha-vs-beta')
    await search.fill('PFL')
    await page.getByRole('link', { name: /PFL.*Organização/ }).tap()
    await expect(page).toHaveURL(/\/pfl$/)
    await expect(search).toBeHidden()
  })

  test('finds a gym directly from quick search', async ({ page }) => {
    await blockAds(page)
    await page.route('**/api/gyms?*', route => route.fulfill({ json: [{ name: 'Iron Gym', slug: 'iron-gym', fighters_count: 4 }] }))
    await page.route('**/api/mma/search?*', route => route.fulfill({ json: { items: [] } }))
    await page.goto('/')
    await page.getByRole('button', { name: 'Busca rápida' }).tap()
    await page.getByRole('searchbox').fill('Iron Gym')
    await expect(page.getByRole('link', { name: /Iron Gym/ })).toHaveAttribute('href', '/gyms/iron-gym')
  })

  test('shows three weekend cards with the saved nationality first and links to the full list', async ({ page }) => {
    await blockAds(page)
    await page.clock.setFixedTime(new Date('2026-12-18T16:00:00Z'))
    await page.addInitScript(() => localStorage.setItem('vektor:agenda-nationality', 'BR'))
    const cards = ['Card Um', 'Card Dois', 'Card Três', 'Card Brasil'].map((name, index) => ({
      id: String(index), name, date: '2026-12-19', org: 'one', path: '/one/events',
      upcoming: true, source_url: null, country: null, location: '', fight_count: 1,
    }))
    await page.route('**/api/mma/agenda?*', (route) => {
      const params = new URL(route.request().url()).searchParams
      const events = params.get('upcoming') === 'false' ? [] : params.has('nationality') ? cards.slice(-1) : cards
      return route.fulfill({ json: { events, total: events.length } })
    })
    await page.route('**/api/results/recent?*', (route) => route.fulfill({
      json: { since: '2026-12-05', until: '2026-12-18', events: [{
        org_id: 'one', org_name: 'ONE', name: 'Card concluído', date: '2026-12-18',
        location: null, fights: [], decided: 3, total: 3,
      }], picks_resolved: 0, picks_correct: 0 },
    }))
    await page.goto('/')
    const summary = page.getByRole('region', { name: 'Resumo do fim de semana' })
    await expect(summary.getByRole('listitem')).toHaveCount(3)
    await expect(summary.getByRole('listitem').first()).toContainText('Card Brasil')
    await summary.getByRole('link', { name: 'Ver resumo completo' }).click()
    await expect(summary.getByRole('listitem')).toHaveCount(5)
    await expect(summary.getByRole('link', { name: /Card concluído/ })).toContainText('3 de 3 lutas com resultado')
  })

  test('opens the agenda from the home page with nationality ready to choose', async ({ page }) => {
    await blockAds(page)
    await page.route('**/api/mma/nationalities', (route) => route.fulfill({ json: ['BR', 'JP'] }))
    await page.goto('/')
    await page.getByRole('link', { name: 'Agenda por nacionalidade' }).click()
    await expect(page).toHaveURL(/\/mma#nationality$/)
    const nationality = page.getByRole('combobox', { name: 'Nacionalidade do atleta' })
    await expect(nationality).toBeFocused()
    await expect(nationality).toHaveValue('')
    await nationality.selectOption('JP')
    await expect(page).toHaveURL(/\/mma\?nationality=JP/)

    await page.goto('/')
    await page.getByRole('link', { name: 'Agenda por nacionalidade' }).click()
    await expect(page).toHaveURL(/\/mma\?nationality=JP#nationality$/)
    await expect(nationality).toHaveValue('JP')

    await nationality.selectOption('')
    await page.goto('/')
    await page.getByRole('link', { name: 'Agenda por nacionalidade' }).click()
    await expect(page).toHaveURL(/\/mma#nationality$/)
    await expect(nationality).toHaveValue('')
  })

  test('keeps the agenda date filters across languages and restores them from the home shortcut', async ({ page }) => {
    await blockAds(page)
    await page.clock.setFixedTime(new Date('2026-12-17T15:00:00Z'))
    const day = '2027-01-17'
    const card = {
      id: 'test-dallas-card', name: 'Test Dallas card', date: '2027-01-16',
      starts_at: '2027-01-16T22:00:00Z', venue_time_zone: 'America/Chicago',
      org: 'ufc', path: '/events/test-dallas-card', upcoming: true, fight_count: 1,
    }
    await page.route('**/api/mma/agenda?*', (route) => {
      const params = new URL(route.request().url()).searchParams
      const match = params.get('time_zone') === 'Asia/Tokyo' && params.get('start') === day && params.get('end') === day
      return route.fulfill({ json: { events: match ? [card] : [], total: Number(match) } })
    })
    await page.goto('/mma')
    await page.getByRole('combobox', { name: 'Fuso horário' }).selectOption('Asia/Tokyo')
    await page.locator('summary').filter({ hasText: 'Mais filtros' }).tap()
    await page.getByLabel('De', { exact: true }).fill(day)
    await page.getByLabel('Até', { exact: true }).fill(day)
    const event = page.getByRole('link', { name: card.name })
    await expect(event).toBeVisible()

    await page.getByRole('button', { name: 'Mudar idioma' }).tap()
    await page.getByRole('button', { name: 'EN', exact: true }).tap()
    await expect(page).toHaveURL(/\/en\/mma\?start=2027-01-17&end=2027-01-17$/)
    await expect(page.getByRole('combobox', { name: 'Time zone' })).toHaveValue('Asia/Tokyo')
    await expect(page.getByLabel('From', { exact: true })).toBeVisible()
    await expect(page.getByLabel('From', { exact: true })).toHaveValue(day)
    await expect(page.getByLabel('Through', { exact: true })).toBeVisible()
    await expect(page.getByLabel('Through', { exact: true })).toHaveValue(day)
    await expect(event).toBeVisible()

    await page.locator('summary').filter({ hasText: 'More filters' }).tap()
    await expect(page.getByLabel('From', { exact: true })).toBeHidden()
    await page.getByRole('button', { name: 'Switch language' }).tap()
    await page.getByRole('button', { name: 'PT', exact: true }).tap()
    await expect(page.getByRole('combobox', { name: 'Fuso horário' })).toHaveValue('Asia/Tokyo')
    await expect(page.getByLabel('De', { exact: true })).toBeHidden()
    await expect(event).toBeVisible()

    await page.locator('summary').filter({ hasText: 'Mais filtros' }).tap()
    await expect(page.getByLabel('De', { exact: true })).toBeVisible()
    await page.evaluate('sessionStorage.clear()')
    await page.goto('/')
    const agenda = page.getByRole('navigation', { name: 'Atalhos' }).getByRole('link', { name: 'Ver agenda de MMA' })
    await agenda.tap()
    await expect(page).toHaveURL(/\/mma\?start=2027-01-17&end=2027-01-17$/)
    await expect(page.getByRole('combobox', { name: 'Fuso horário' })).toHaveValue('Asia/Tokyo')
    await expect(page.getByLabel('De', { exact: true })).toBeVisible()
    await expect(page.getByLabel('De', { exact: true })).toHaveValue(day)
    await expect(page.getByLabel('Até', { exact: true })).toHaveValue(day)
    await expect(event).toBeVisible()

    await page.getByRole('button', { name: 'Limpar filtros', exact: true }).tap()
    await page.goto('/')
    await expect(agenda).toHaveAttribute('href', '/mma')
  })

  test('shows shortcuts below the home highlight and keeps the section menu clear of the footer', async ({ page }) => {
    await blockAds(page)
    await page.goto('/')
    const shortcuts = page.getByRole('navigation', { name: 'Atalhos' })
    await expect(shortcuts).toBeVisible()
    await expect(shortcuts).toHaveCSS('position', 'static')
    const highlight = await page.locator('#predictions').boundingBox()
    expect((await shortcuts.boundingBox())!.y).toBeGreaterThanOrEqual(highlight!.y + highlight!.height)

    await shortcuts.getByRole('link', { name: 'Rankings', exact: true }).tap()
    await expect(page).toHaveURL(/\/rankings$/)
    const menu = page.getByRole('navigation', { name: 'Navegação principal' })
    const lastLink = page.getByRole('contentinfo').getByRole('link').last()
    await expect(menu).toHaveCSS('position', 'fixed')
    await lastLink.scrollIntoViewIfNeeded()
    await expect.poll(async () => {
      const footer = await lastLink.boundingBox()
      const bar = await menu.boundingBox()
      return Boolean(footer && bar && footer.y >= 0 && footer.y + footer.height <= bar.y)
    }).toBe(true)
  })
})

test.describe('mobile UFC rankings', () => {
  test.use({ viewport: devices['Pixel 7'].viewport, isMobile: true, hasTouch: true, locale: 'pt-BR' })

  test('keeps the selected pound-for-pound list when the language menu changes the address', async ({ page }) => {
    await blockAds(page)
    const category = (name: string, fighter: string) => ({
      category: name,
      is_p4p: true,
      entries: [{ rank: 1, fighter, rank_change: null, win_rate: null, last_fight: null, athlete_url: null }],
    })
    await page.route('**/api/rankings?*', (route) => route.fulfill({
      json: [category("Pound-for-Pound (Men's)", 'First Male Fighter'), category("Pound-for-Pound (Women's)", 'First Female Fighter')],
    }))
    await page.goto('/rankings')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await button('P4P (peso por peso)').tap()
    await button('Feminino').tap()
    await button('Mudar idioma').tap()
    await button('EN').tap()
    await expect(page).toHaveURL(/\/en\/rankings\?/)
    await expect(button('P4P (pound-for-pound)')).toHaveAttribute('aria-pressed', 'true')
    await expect(button('Women’s')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('First Female Fighter', { exact: true })).toBeVisible()

    await button('Men’s').tap()
    await button('Switch language').tap()
    await button('FR').tap()
    await expect(page).toHaveURL(/\/fr\/rankings\?/)
    await expect(button('Livre pour livre (P4P)')).toHaveAttribute('aria-pressed', 'true')
    await expect(button('Masculin')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('First Male Fighter', { exact: true })).toBeVisible()
  })

  test('keeps the selected division when the language menu changes the address', async ({ page }) => {
    await blockAds(page)
    await page.route('**/api/rankings?*', (route) => route.fulfill({
      json: [
        { category: 'Bantamweight', fighter: 'Bantamweight Leader' },
        { category: 'Lightweight', fighter: 'Lightweight Leader' },
      ].map(({ category, fighter }) => ({
        category,
        is_p4p: false,
        entries: [{ rank: 1, fighter, rank_change: null, win_rate: null, last_fight: null, athlete_url: null }],
      })),
    }))
    await page.goto('/rankings')
    const division = page.getByRole('combobox')
    await expect(division).toHaveValue('Bantamweight')
    await division.selectOption('Lightweight')
    await page.getByRole('button', { name: 'Mudar idioma' }).tap()
    await page.getByRole('button', { name: 'EN', exact: true }).tap()
    await expect(page).toHaveURL(/\/en\/rankings\?division=Lightweight$/)
    await expect(page.getByRole('button', { name: 'Divisions' })).toHaveAttribute('aria-pressed', 'true')
    await expect(division).toHaveValue('Lightweight')
    await expect(page.getByText('Lightweight Leader', { exact: true })).toBeVisible()
  })

  async function mockRankingSelections(page: Page) {
    const groups = [
      ['Bantamweight', false, 'Bantamweight Leader'],
      ['Lightweight', false, 'Lightweight Leader'],
      ["Pound-for-Pound (Men's)", true, 'First Male Fighter'],
      ["Pound-for-Pound (Women's)", true, 'First Female Fighter'],
    ] as const
    await page.route('**/api/rankings?*', (route) => route.fulfill({
      json: groups.map(([category, is_p4p, fighter]) => ({
        category,
        is_p4p,
        entries: [{ rank: 1, fighter, rank_change: null, win_rate: null, last_fight: null, athlete_url: null }],
      })),
    }))
  }

  test('remembers both ranking selections when returning through the mobile menu', async ({ page }) => {
    await blockAds(page)
    await mockRankingSelections(page)
    await page.goto('/rankings')
    const division = page.locator('#ranking-division')
    const p4p = page.getByRole('button', { name: 'P4P (peso por peso)' })
    const female = page.getByRole('button', { name: 'Feminino', exact: true })
    await division.selectOption('Lightweight')
    await p4p.tap()
    await female.tap()

    const navigation = page.getByRole('navigation', { name: 'Navegação principal' })
    await navigation.getByRole('link', { name: 'Resultados', exact: true }).tap()
    await expect(page).toHaveURL(/\/results$/)
    await navigation.getByRole('button', { name: 'Mais', exact: true }).tap()
    await page.locator('#mobile-more-menu').getByRole('link', { name: 'Rankings', exact: true }).tap()
    await expect(page).toHaveURL(/\/rankings$/)
    await expect(division).toHaveValue('Lightweight')
    await expect(page.getByText('Lightweight Leader', { exact: true })).toBeVisible()
    await p4p.tap()
    await expect(female).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('First Female Fighter', { exact: true })).toBeVisible()

    await page.goto('/rankings?division=Bantamweight')
    await expect(division).toHaveValue('Bantamweight')
  })

  test('shared ranking links override the recipient’s saved selections', async ({ page, browser }) => {
    await blockAds(page)
    await mockRankingSelections(page)
    await page.addInitScript(() => {
      localStorage.setItem('vektor:ufc-rankings-division', 'Lightweight')
      localStorage.setItem('vektor:ufc-rankings-p4p', "Pound-for-Pound (Women's)")
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async ({ url }: { url?: string }) => sessionStorage.setItem('test:shared-ranking', url ?? ''),
      })
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (url: string) => sessionStorage.setItem('test:copied-ranking', url) },
      })
    })
    await page.goto('/rankings')
    const share = page.getByRole('button', { name: 'Compartilhar ranking' })
    await expect(page.locator('#ranking-division')).toHaveValue('Lightweight')
    await share.tap()
    const divisionUrl = await page.evaluate(() => sessionStorage.getItem('test:shared-ranking'))
    expect(divisionUrl).toMatch(/\/rankings\?division=Lightweight$/)

    await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined }))
    await page.getByRole('button', { name: 'P4P (peso por peso)' }).tap()
    await expect(page.getByRole('button', { name: 'Feminino', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await share.tap()
    await expect(page.getByRole('status').filter({ hasText: 'Link copiado' })).toBeVisible()
    const p4pUrl = await page.evaluate(() => sessionStorage.getItem('test:copied-ranking'))
    expect(p4pUrl).toContain('/rankings?view=p4p&p4p=')

    const recipient = await browser.newPage({ viewport: devices['Pixel 7'].viewport, isMobile: true, hasTouch: true, locale: 'pt-BR' })
    try {
      await blockAds(recipient)
      await mockRankingSelections(recipient)
      await recipient.addInitScript(() => {
        localStorage.setItem('vektor:ufc-rankings-division', 'Bantamweight')
        localStorage.setItem('vektor:ufc-rankings-p4p', "Pound-for-Pound (Men's)")
      })
      await recipient.goto(divisionUrl!)
      await expect(recipient.locator('#ranking-division')).toHaveValue('Lightweight')
      await recipient.goto(p4pUrl!)
      await expect(recipient.getByRole('button', { name: 'P4P (peso por peso)' })).toHaveAttribute('aria-pressed', 'true')
      await expect(recipient.getByRole('button', { name: 'Feminino', exact: true })).toHaveAttribute('aria-pressed', 'true')
    } finally {
      await recipient.close()
    }
  })
})

test('an address that is not a page tells search engines not to index it', async ({ page }) => {
  await blockAds(page)
  await page.goto('/this-page-does-not-exist')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex')
})

test.describe('accessibility (axe, WCAG 2.0 A and AA)', () => {
  for (const [name, path] of [
    ['the Portuguese home page', '/'],
    ['the English home page', '/en'],
    ['the French home page', '/fr'],
    ['the Spanish home page', '/es'],
  ] as const) {
    test(name, async ({ page }) => {
      await blockAds(page)
      await page.goto(path)
      await expect(page.locator('h1').first()).toBeVisible()
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      const serious = violations.filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
      expect(serious.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`)).toEqual([])
    })
  }
})

test.describe('responsive shortcut layout', () => {
  for (const [width, columns] of [[360, 2], [1366, 3]]) {
    test('keeps the six shortcuts readable at ' + width, async ({ page }) => {
      await blockAds(page)
      await page.setViewportSize({ width, height: 850 })
      await page.goto('/')
      const links = page.locator('.home-tools a')
      await expect(links).toHaveCount(6)
      await page.evaluate('document.fonts.ready.then(() => true)')
      const boxes = await links.evaluateAll(nodes => nodes.map(n => {
        const r = n.getBoundingClientRect()
        return { x: Math.round(r.x), right: r.right, height: r.height, clipped: n.scrollWidth > n.clientWidth + 1 }
      }))
      expect(new Set(boxes.map(b => b.x)).size).toBe(columns)
      for (const box of boxes) {
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.right).toBeLessThanOrEqual(width)
        expect(box.height).toBeGreaterThanOrEqual(44)
        expect(box.clipped).toBe(false)
      }
    })
  }
})
