import userEvent from '@testing-library/user-event'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import { LandingHero } from '../pages/landing/LandingHero'
import App from '../App'
import i18n from '../i18n'
import { headToHeadPath } from '../shared/components/FeaturedMatchup'
import { featuredPick } from '../shared/data/featuredPick'
import type { EventSummary, UpcomingPick } from '../shared/types/api'
import { respond, routes } from './fixtures'

const get = vi.fn(async (url: string) => ({ data: respond(url) }))

vi.mock('axios', () => {
  const instance = {
    get: (url: string) => get(url),
    post: async () => ({ data: respond('/predict') }),
  }
  return { default: { create: () => instance }, create: () => instance }
})

const renderAt = (path: string, basename = '/') =>
  render(
    <MemoryRouter basename={basename} initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )

describe('headToHeadPath', () => {
  it('encodes both names for the head-to-head page', () => {
    expect(headToHeadPath('Alex Pereira', 'Magomed Ankalaev')).toBe('/head-to-head?a=Alex+Pereira&b=Magomed+Ankalaev')
    expect(headToHeadPath('A & B', "C'D")).toBe('/head-to-head?a=A+%26+B&b=C%27D')
  })
})

describe('Landing', () => {
  it('does not promote a placeholder event while results are loading', () => {
    render(<MemoryRouter><LandingHero today="2026-12-20" results={[]} resultsLoading /></MemoryRouter>)
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByText('Next UFC card')).toBeNull()
  })

  it('keeps upcoming UFC fighters out of a Jungle Fight results poster', async () => {
    const result = { org_id: 'jungle-fight', org_name: 'Jungle Fight', name: 'Jungle Fight 159',
      date: '2026-12-19', location: null, fights: [], decided: 16, total: 16 }
    render(<MemoryRouter><LandingHero today="2026-12-20" results={[result]} /></MemoryRouter>)
    const next = await screen.findByRole('link', { name: /UFC 900/ })
    const poster = screen.getByRole('region', { name: result.name })
    expect(poster).not.toContainElement(next)
    expect(poster).not.toHaveTextContent(/Alpha One|Beta Two/)
    expect(within(poster).getByRole('link', { name: /See results/i })).toBeInTheDocument()
  })

  it('shows complementary probabilities in corner order for the featured bout only', async () => {
    const previous = routes['/predict/upcoming']
    routes['/predict/upcoming'] = [
      ...(previous as UpcomingPick[]),
      { event_name: 'UFC 900: Alpha vs. Beta', event_date: '2030-01-01', fighter_1: 'Alpha One',
        fighter_2: 'Beta Two', predicted_winner: 'Beta Two', probability: 0.625, fighter_1_probability: 0.375 },
    ]
    try {
      renderAt('/')
      const card = within(await screen.findByRole('region', { name: 'UFC 900: Alpha vs. Beta' }))
      await card.findByText('37%')
      expect(card.getAllByText(/^\d+%$/).map(node => node.textContent)).toEqual(['37%', '63%'])
    } finally {
      routes['/predict/upcoming'] = previous
    }
  })

  it('links to results and rankings without loading extra lists', async () => {
    renderAt('/')
    expect(await screen.findByRole('link', { name: 'Results' })).toHaveAttribute('href', '/results')
    expect(screen.getByRole('link', { name: 'Rankings' })).toHaveAttribute('href', '/rankings')
    expect(screen.queryByRole('region', { name: 'Recent results' })).toBeNull()
  })

  it.each([
    ['pt-BR', '', 'Ver análise da luta'],
    ['en-US', '/en', 'Explore the fight'],
    ['fr-FR', '/fr', 'Voir l’analyse du combat'],
    ['es-419', '/es', 'Ver análisis de la pelea'],
  ])('links directly to the next headliner in %s', async (language, prefix, label) => {
    await i18n.changeLanguage(language)
    renderAt(`${prefix}/`, prefix || '/')

    const card = await screen.findByRole('region', { name: 'UFC 900: Alpha vs. Beta' })
    expect(within(card).getByText('Alpha One')).toBeInTheDocument()
    expect(within(card).getByText('Beta Two')).toBeInTheDocument()
    expect(card.querySelector('time')).toHaveAttribute('datetime', '2030-01-01')
    expect(within(card).getByRole('link', { name: label })).toHaveAttribute('href', `${prefix}/fight/alpha-one-vs-beta-two?event=ufc-900-alpha-vs-beta`)
    for (const image of within(card).getAllByRole('img')) {
      expect(image).toHaveAttribute('fetchpriority', 'high')
      expect(image).toHaveAttribute('loading', 'eager')
    }
  })

  it('defaults to the venue, converts the date in a selected zone, and remembers the choice', async () => {
    await i18n.changeLanguage('pt-BR')
    const previous = routes['/events/upcoming'] as EventSummary[]
    routes['/events/upcoming'] = [{ ...previous[0], starts_at: '2030-01-02T00:30:00Z', venue_time_zone: 'America/Chicago' }]
    try {
      const home = renderAt('/')
      const card = await screen.findByRole('region', { name: 'UFC 900: Alpha vs. Beta' })
      const zone = within(card).getByRole('combobox', { name: 'Fuso horário' })
      expect(zone).toHaveValue('venue')
      expect(within(card).getByText(/18:30.*hora local/)).toHaveAttribute('datetime', '2030-01-02T00:30:00Z')
      expect(card.querySelector('time')).toHaveAttribute('datetime', '2030-01-01')
      await userEvent.selectOptions(zone, 'Asia/Tokyo')
      expect(within(card).getByText(/09:30/)).toHaveAttribute('datetime', '2030-01-02T00:30:00Z')
      expect(card.querySelector('time')).toHaveAttribute('datetime', '2030-01-02')
      home.unmount()
      renderAt('/')
      expect(await screen.findByRole('combobox', { name: 'Fuso horário' })).toHaveValue('Asia/Tokyo')
    } finally {
      localStorage.removeItem('vektor:formats')
      routes['/events/upcoming'] = previous
    }
  })

  it('links to the schedule and keeps the directory accessible', async () => {
    renderAt('/')

    expect(await screen.findByRole('heading', { level: 1, name: 'MMA in one place' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open MMA schedule' })).toHaveAttribute('href', '/mma')
    expect(screen.getByRole('link', { name: 'Explore organizations' })).toHaveAttribute('href', '/#organizations-grid')
    // No organization is chosen for the visitor: there is no switcher on the home page.
    expect(screen.queryByRole('group', { name: 'Organization' })).toBeNull()
  })

  it('closes with the project and the links to the model and its record, without the detailed figures', async () => {
    renderAt('/')
    const project = (await screen.findByRole('link', { name: 'About the project' })).closest('footer')!

    expect(within(project).getByRole('link', { name: 'How the model works' })).toHaveAttribute('href', '/model')
    expect(within(project).getByRole('link', { name: 'Prediction record' })).toHaveAttribute('href', '/track-record')
    expect(project.textContent).not.toMatch(/\d+%/)
  })
})

describe('the organization directory', () => {
  const directory = async () => (await screen.findByRole('heading', { name: 'Organizations', level: 2 })).closest('section')!
  const hrefs = (root: Element) => Array.from(root.querySelectorAll('li > a')).map((link) => link.getAttribute('href'))

  it('lists the eleven organizations once, the UFC first, all of the same kind', async () => {
    renderAt('/')
    const root = await directory()

    expect(hrefs(root)).toEqual(['/home', '/pfl', '/one', '/bellator', '/rizin', '/ksw', '/lfa', '/cage-warriors', '/oktagon', '/jungle-fight', '/invicta'])
    const classes = new Set(Array.from(root.querySelectorAll('li > a')).map((link) => link.className))
    expect(classes.size).toBe(1)
  })

  it('names the real coverage of each one', async () => {
    renderAt('/')
    const root = await directory()
    const item = (href: string) => root.querySelector(`li > a[href="${href}"]`)!

    expect(item('/home')).toHaveTextContent('UFC')
    expect(item('/invicta')).toHaveTextContent('Invicta FC')
    expect(item('/bellator')).toHaveTextContent(/^Bellator$/)
  })

  it('is on screen at once, before the API answers, and asks it for nothing', async () => {
    get.mockClear()
    renderAt('/')
    expect(screen.getByRole('heading', { name: 'Organizations', level: 2 })).toBeInTheDocument()
    await directory()

    const asked = get.mock.calls.map(([url]) => url.split('?')[0])
    expect(asked.filter((url) => /events|data-info/.test(url))).toEqual(['/events/upcoming'])
  })
})

describe('featuredPick', () => {
  const pick = (event_date: string, card_position: number | null, fighter_1: string) =>
    ({ event_name: 'E', event_date, fighter_1, fighter_2: 'X', predicted_winner: fighter_1, probability: 0.6, fighter_1_probability: 0.6, card_position }) as UpcomingPick

  it('takes the main event of the earliest card still to come', () => {
    expect(featuredPick([pick('2030-02-01', 1, 'Later'), pick('2030-01-01', 2, 'Co-main'), pick('2030-01-01', 1, 'Main')], '2026-01-01')?.fighter_1).toBe('Main')
  })

  it('keeps the listed order when the card order is unknown, and skips past cards', () => {
    expect(featuredPick([pick('2020-01-01', null, 'Past'), pick('2030-01-01', null, 'First'), pick('2030-01-01', null, 'Second')], '2026-01-01')?.fighter_1).toBe('First')
    expect(featuredPick([pick('2020-01-01', 1, 'Past')], '2026-01-01')).toBeNull()
  })
})

describe('switching organization', () => {
  it('every organization page names the organization in the header and leads back to the directory', async () => {
    renderAt('/pfl')

    const switcher = await screen.findByRole('group', { name: 'Organization' })
    expect(within(switcher).getByRole('button')).toHaveTextContent('PFL')
    expect(within(switcher).getByRole('link', { name: 'See all in the directory' })).toHaveAttribute('href', '/#organizations-grid')
  })
})
