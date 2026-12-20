import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import App from '../App'
import { edgeLabel, formatProbability } from '../shared/data/probability'
import { searchFighters } from '../shared/data/searchFighters'
import type { FighterProfile } from '../shared/types/api'
import { alpha, beta, quickSearchFixture, respond } from './fixtures'

// A bigger catalog than the shared fake API has (one division with more fighters than fit on a page), and a count of
// how many times the catalog is requested.
const api = vi.hoisted(() => ({ fighterRequests: 0, extraFighters: 0 }))

vi.mock('axios', () => {
  const instance = {
    get: async (url: string, options?: { params?: { q?: string } }) => {
      if (url === '/fighters') {
        api.fighterRequests += 1
        const extra = Array.from({ length: api.extraFighters }, (_, index) => ({
          ...alpha,
          name: `Runner ${String(index + 1).padStart(2, '0')}`,
          nickname: null,
          win_rate: 0.5 - index / 1000,
          fighter_url: null,
          // One runner from another country, for the country filter.
          ...(index === 0 ? { country: 'United States', country_code: 'us', nationalities: [{ name: 'United States', code: 'us' }] } : {}),
        }))
        return { data: [alpha, beta, ...extra] }
      }
      if (url === '/mma/search') return { data: quickSearchFixture(options?.params?.q ?? '') }
      return { data: respond(url) }
    },
    post: async () => ({ data: respond('/predict') }),
  }
  return { default: { create: () => instance }, create: () => instance }
})

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('probability on screen', () => {
  it('rounds in the middle and does not claim more than the model can back at the ends', () => {
    expect(formatProbability(0.634)).toBe('63%')
    expect(formatProbability(0.5)).toBe('50%')
    expect(formatProbability(0.9)).toBe('90%+')
    expect(formatProbability(0.987)).toBe('90%+')
    expect(formatProbability(0.1)).toBe('<10%')
    expect(formatProbability(0.013)).toBe('<10%')
    expect(formatProbability(0.1001)).toBe('10%')
  })

  it('names the size of the favorite\'s edge', () => {
    expect(edgeLabel(0.52)).toBe('Toss-up')
    expect(edgeLabel(0.6)).toBe('Slight edge')
    expect(edgeLabel(0.72)).toBe('Clear edge')
    expect(edgeLabel(0.85)).toBe('Strong edge')
  })
})

describe('searching fighters by name', () => {
  const people = [
    { ...alpha, name: 'Jon Jones', nickname: 'Bones', total_fights: 28 },
    { ...alpha, name: 'Jon Fitch', nickname: null, total_fights: 40 },
    { ...alpha, name: 'Ciryl Gane', nickname: 'Bon Gamin', total_fights: 14 },
    { ...alpha, name: 'Błachowicz Jan', nickname: null, total_fights: 20 },
  ] as FighterProfile[]

  it('puts names that start with the text first, then the ones with more fights', () => {
    expect(searchFighters(people, 'jon').map((f) => f.name)).toEqual(['Jon Fitch', 'Jon Jones'])
    expect(searchFighters(people, 'jones').map((f) => f.name)).toEqual(['Jon Jones'])
  })

  it('finds a nickname, ignores accents and case, and returns nothing for an empty box', () => {
    expect(searchFighters(people, 'bones').map((f) => f.name)).toEqual(['Jon Jones'])
    expect(searchFighters(people, 'Jon Jnoes').map(f => f.name)).toEqual(['Jon Jones'])
    expect(searchFighters(people, 'BLACHOWICZ').map((f) => f.name)).toEqual(['Błachowicz Jan'])
    expect(searchFighters(people, '   ')).toEqual([])
  })
})

describe('one h1 per page', () => {
  const pages: [string, string, string | RegExp][] = [
    ['Landing', '/', /mma in one place/i],
    ['UFC home', '/home', 'Alpha One'],
    ['Fighters', '/fighters', /weight classes/i],
    ['Events', '/events', 'UFC fight cards'],
    ['Rankings', '/rankings', /divisional & pound-for-pound/i],
    ['Champions', '/champions', 'Current champions'],
    ['Record book', '/record-book', 'Total Fights'],
    ['Never happened', '/cancelled-fights', /the fights that never happened/i],
    ['Personal history', '/my-card', /personal history/i],
    ['Career game', '/career', /simulate your ufc career/i],
    ['Track record', '/track-record', /waiting for the first results/i],
    ['Head-to-head', '/head-to-head', /^head-to-head$/i],
    ['Predict', '/predictor', /fighter/i],
    ['Matchup (now the predictor)', '/matchup-intelligence', /select two fighters to simulate the matchup/i],
    ['About', '/about', /sources and credits/i],
    ['Data', '/data', /from the official site to the prediction/i],
    ['System', '/model', /how the model works/i],
  ]

  it.each(pages)('%s', async (_name, path, expected) => {
    renderAt(path)
    await screen.findAllByText(expected, undefined, { timeout: 10000 })
    await screen.findByRole('heading', { level: 1 }, { timeout: 10000 })
    expect(document.querySelectorAll('h1')).toHaveLength(1)
  })
})

describe('the fighter catalog is requested once', () => {
  it('however many parts of the home page use it', async () => {
    api.fighterRequests = 0
    api.extraFighters = 0
    renderAt('/home')
    await screen.findAllByText('Alpha One', undefined, { timeout: 10000 })
    await waitFor(() => expect(api.fighterRequests).toBeGreaterThan(0))
    expect(api.fighterRequests).toBe(1)
  })
})

describe('the fighters page', () => {
  it('shows a page of fighters at a time and adds more on request', async () => {
    api.extraFighters = 40 // 42 in the lightweight division in total
    renderAt('/fighters')
    expect(await screen.findByText(/Showing 24 of 42/, undefined, { timeout: 10000 })).toBeInTheDocument()
    expect(screen.queryByText('Runner 40')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /show 18 more/i }))
    expect(await screen.findByText('Runner 40')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /show .* more/i })).not.toBeInTheDocument()
  })

  it('"show all" lists everyone, and a new search starts the list over', async () => {
    api.extraFighters = 40
    renderAt('/fighters')
    await userEvent.click(await screen.findByRole('button', { name: /show all 42/i }, { timeout: 10000 }))
    expect(await screen.findByText('Runner 40')).toBeInTheDocument()

    await userEvent.type(screen.getByRole('textbox', { name: /search fighter or nickname/i }), 'Runner')
    expect(await screen.findByText(/Showing 24 of 40/)).toBeInTheDocument()
  })

  it('filters by country, with each country named and counted', async () => {
    api.extraFighters = 40
    renderAt('/fighters')
    await userEvent.click(await screen.findByRole('button', { name: /^filters/i }))
    const select = await screen.findByRole('combobox', { name: /filter by country/i }, { timeout: 10000 })
    expect(screen.getByRole('option', { name: 'United States (1)' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Brazil (41)' })).toBeInTheDocument()

    await userEvent.selectOptions(select, 'us')
    expect(await screen.findByText('Runner 01')).toBeInTheDocument()
    expect(screen.queryByText('Alpha One')).not.toBeInTheDocument()
  })

  it('shows every division on one page on request', async () => {
    api.extraFighters = 0
    renderAt('/fighters')
    expect(await screen.findByRole('heading', { name: 'Lightweight' })).toBeInTheDocument()
    const division = screen.getByRole('combobox', { name: 'Weight class' })
    expect(division).toHaveValue('lightweight')
    await userEvent.selectOptions(division, 'all')
    expect(division).toHaveValue('all')
    expect(screen.getByRole('heading', { name: 'Lightweight' })).toBeInTheDocument()
    expect(screen.getByText('Alpha One')).toBeInTheDocument()
  })

  it('reads its filters from the address, and clears them without touching the rest of it', async () => {
    api.extraFighters = 40
    renderAt('/fighters?country=us&division=all')
    expect(await screen.findByText('Runner 01', undefined, { timeout: 10000 })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Weight class' })).toHaveValue('all')
    expect(screen.queryByText('Alpha One')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByText('Alpha One')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Weight class' })).toHaveValue('all')
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
  })

  it('filters by age, and ignores a value the address should not have', async () => {
    api.extraFighters = 0
    renderAt('/fighters?age=nonsense')
    expect(await screen.findByText('Alpha One', undefined, { timeout: 10000 })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^filters/i }))
    const select = screen.getByRole('combobox', { name: /filter by age/i })
    expect(select).toHaveValue('')
    await userEvent.selectOptions(select, '31-35') // both fighters are 30
    expect(await screen.findByText('No fighters found')).toBeInTheDocument()
    await userEvent.selectOptions(select, '26-30')
    expect(await screen.findByText('Alpha One')).toBeInTheDocument()
  })

  it('keeps the stance and badge filters behind a toggle', async () => {
    api.extraFighters = 0
    renderAt('/fighters')
    const toggle = await screen.findByRole('button', { name: /^filters/i }, { timeout: 10000 })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('fighter-extra-filters')).toHaveClass('hidden')

    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('fighter-extra-filters')).toHaveClass('grid')
  })
})

describe('the header search', () => {
  it('finds a fighter from any page and opens their profile', async () => {
    api.extraFighters = 0
    renderAt('/events')
    await userEvent.click(await screen.findByRole('button', { name: /quick search/i }, { timeout: 10000 }))
    await userEvent.type(screen.getByRole('searchbox', { name: /find a fighter, event or organization/i }), 'beta')

    const option = await screen.findByRole('link', { name: /^Beta Two/ })
    await userEvent.keyboard('{ArrowDown}')
    expect(option).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    expect(await screen.findByRole('button', { name: /close performance profile/i }, { timeout: 10000 })).toBeInTheDocument()
    // the box closes once a fighter is picked
    expect(screen.queryByRole('searchbox', { name: /find a fighter, event or organization/i })).not.toBeInTheDocument()
  })

  it('opens with the / key and closes with Escape', async () => {
    renderAt('/events')
    await screen.findByRole('button', { name: /quick search/i }, { timeout: 10000 })
    await userEvent.keyboard('/')
    const box = await screen.findByRole('searchbox', { name: /find a fighter, event or organization/i })
    expect(box).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('searchbox', { name: /find a fighter, event or organization/i })).not.toBeInTheDocument()
  })

  it('says so when nobody matches', async () => {
    renderAt('/events')
    await userEvent.click(await screen.findByRole('button', { name: /quick search/i }, { timeout: 10000 }))
    await userEvent.type(screen.getByRole('searchbox', { name: /find a fighter, event or organization/i }), 'zzzz')
    expect(await screen.findByText(/No results found/)).toBeInTheDocument()
  })
})

describe('sharing a matchup', () => {
  it('copies a link to the pair', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>(async () => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    renderAt('/matchup-intelligence?a=Alpha%20One&b=Beta%20Two')
    await userEvent.click(await screen.findByRole('button', { name: /copy matchup link/i }, { timeout: 10000 }))

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    const link = new URL(writeText.mock.calls[0][0])
    // The tests run in English, so the copied link has the /en prefix.
    expect(link.pathname).toBe('/en/predictor')
    expect(link.searchParams.get('a')).toBe('Alpha One')
    expect(link.searchParams.get('b')).toBe('Beta Two')
    expect(within(screen.getByRole('button', { name: /link copied/i })).getByRole('status')).toHaveTextContent('Link copied')
  })
})

describe('French localization (fr-FR)', () => {
  it('switches the interface to French from the language switcher', async () => {
    renderAt('/home')
    await screen.findAllByText('Alpha One', undefined, { timeout: 10000 })

    const frButtons = screen.getAllByRole('button', { name: 'FR' })
    await userEvent.click(frButtons[0])

    expect(await screen.findByText(/Pronostic du combat principal/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Voir la carte complète/i).length).toBeGreaterThan(0)
    expect(screen.getByText(/Projet indépendant, sans affiliation/i)).toBeInTheDocument()
  })
})

describe('Spanish localization (es-419)', () => {
  it('switches the interface to Spanish from the language switcher', async () => {
    renderAt('/home')
    await screen.findAllByText('Alpha One', undefined, { timeout: 10000 })

    const esButtons = screen.getAllByRole('button', { name: 'ES' })
    await userEvent.click(esButtons[0])

    expect(await screen.findByText(/Pronóstico de la pelea estelar/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Ver la cartelera completa/i).length).toBeGreaterThan(0)
    expect(screen.getByText(/Proyecto independiente, sin afiliación/i)).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('es-419')
  })

  it('names the edge of the favorite in Spanish', () => {
    expect(edgeLabel(0.5, 'es-419')).toBe('Pelea pareja')
    expect(edgeLabel(0.9, 'es-419')).toBe('Amplio favoritismo')
  })
})
