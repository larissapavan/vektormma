import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import App from '../App'
import i18n from '../i18n'
import { newsSnapshotKey, readNewsSnapshot } from '../pages/landing/landingNews'
import type { EventPage, RecentResults } from '../shared/types/api'
import { respond, routes } from './fixtures'

// Every request goes to a tiny fake API, so the real hooks and the real api.ts run, and no network is needed.
vi.mock('axios', () => {
  const instance = {
    get: async (url: string) => ({ data: respond(url) }),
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

/** Page, a route that exercises it, and text only that page shows once its data has loaded. */
const pages: [string, string, string | RegExp][] = [
  ['Landing', '/', /explore organizations/i],
  ['UFC home', '/home', 'Alpha One'],
  ['Fighters', '/fighters', /weight classes/i],
  ['Events', '/events', 'UFC fight cards'],
  ['Results', '/results', 'UFC 900: Alpha vs. Beta'],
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

describe('every page opens and shows its data', () => {
  it.each(pages)('%s', async (_name, path, expected) => {
    renderAt(path)
    expect(await screen.findAllByText(expected, undefined, { timeout: 10000 })).not.toHaveLength(0)
  })
})

describe('the pages that depend on the API', () => {
  it.each([true, false])('features current results on the home and only names the followed fighter (partial: %s)', async (partial) => {
    const savedResults = routes['/results/recent'] as RecentResults
    const today = new Date().toISOString().slice(0, 10)
    const event = savedResults.events[0]
    const decided = partial ? 1 : 2
    const currentResults = { ...savedResults, since: today, until: today, events: [
      { ...event, date: today, decided, total: 2, fights: event.fights.slice(0, decided) },
    ] }
    localStorage.removeItem(newsSnapshotKey)
    localStorage.setItem('vektor:hide-spoilers', '1')
    localStorage.setItem('vektor:mma-favorites', JSON.stringify([
      { kind: 'fighter', org: 'ufc', id: 'Beta Two', name: 'Beta Two', path: '/fighters/beta-two', date: null },
    ]))
    try {
      routes['/results/recent'] = { ...currentResults, events: [] }
      const firstVisit = renderAt('/')
      await waitFor(() => expect(readNewsSnapshot().results).toEqual([]))
      expect(screen.queryByRole('region', { name: 'Since your last visit' })).not.toBeInTheDocument()
      firstVisit.unmount()

      routes['/results/recent'] = currentResults
      const returnVisit = renderAt('/')
      expect(await screen.findByText(partial ? 'Partial results' : 'Latest results')).toBeVisible()
      expect(screen.getByText(`${decided} of 2 fights have results`)).toBeVisible()
      expect(screen.getByRole('link', { name: 'See results' })).toHaveAttribute('href', '/events/ufc-900-alpha-vs-beta')
      const favorites = await screen.findByRole('region', { name: 'Since your last visit' })
      expect(within(favorites).getByText('Beta Two')).toBeVisible()
      expect(within(favorites).queryByText('Alpha One')).not.toBeInTheDocument()
      await waitFor(() => expect(readNewsSnapshot().results?.length).toBeGreaterThan(0))
      returnVisit.unmount()

      renderAt('/')
      await screen.findByText(partial ? 'Partial results' : 'Latest results')
      expect(screen.queryByRole('region', { name: 'Since your last visit' })).not.toBeInTheDocument()
    } finally {
      routes['/results/recent'] = savedResults
      localStorage.removeItem('vektor:hide-spoilers')
      localStorage.removeItem('vektor:mma-favorites')
      localStorage.removeItem(newsSnapshotKey)
    }
  })

  it('shows awaiting confirmation for an elapsed card and removes its simulation action', async () => {
    const path = '/events/ufc-awaiting-test'
    const record = routes['/events/ufc-900-alpha-vs-beta'] as EventPage
    routes[path] = { ...record, slug: 'ufc-awaiting-test', status: 'upcoming', date: '2000-01-01', decided: 0,
      fights: record.fights.map((fight) => ({ ...fight, winner: null, outcome: 'pending', method: null })) }
    try {
      renderAt(path)
      expect(await screen.findByText('Awaiting confirmation')).toBeVisible()
      expect(screen.getByText('Fights awaiting confirmation')).toBeVisible()
      expect(screen.queryByRole('link', { name: 'Simulate the main event' })).not.toBeInTheDocument()
    } finally {
      delete routes[path]
    }
  })

  it('hides past cards from a stale agenda and offers no calendar download', async () => {
    const upcoming = {
      id: 'upcoming-one-card', org: 'one', name: 'Upcoming ONE card',
      path: '/one/events?q=Upcoming+ONE+card', date: new Date().toISOString().slice(0, 10), upcoming: true,
    }
    routes['/mma/agenda'] = {
      events: [{ ...upcoming, id: 'past-one-card', name: 'Past ONE card', date: '2000-01-01' }, upcoming],
      total: 2,
    }
    try {
      renderAt('/mma')
      expect(await screen.findByRole('link', { name: 'Upcoming ONE card' })).toBeVisible()
      expect(screen.queryByRole('link', { name: 'Past ONE card' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /calendar/i })).not.toBeInTheDocument()
    } finally {
      delete routes['/mma/agenda']
    }
  })

  it('displays the selected nationality and the corresponding bouts in past cards', async () => {
    routes['/mma/nationalities'] = ['BR', 'JP']
    routes['/mma/agenda'] = { total: 1, events: [{
      id: 'international-card', org: 'one', name: 'International card', date: '2026-10-08',
      path: '/one/events', location: 'Tokyo, Japan', upcoming: false,
      matching_bouts: [{ fighter_1: 'Ana Silva', fighter_2: 'Opponent', matching: ['Ana Silva'],
        winner: 'Ana Silva', outcome: 'win', discipline: 'MMA' }],
    }] }
    try {
      renderAt('/mma?period=past&nationality=BR')
      const nationality = await screen.findByRole('combobox', { name: 'Athlete nationality' })
      expect(nationality).toHaveValue('BR')
      expect(await screen.findByText('Winner Ana Silva')).toBeVisible()
      expect(within(nationality).getByRole('option', { name: 'Japan' })).toBeInTheDocument()
    } finally {
      delete routes['/mma/nationalities']
      delete routes['/mma/agenda']
    }
  })

  it('opens an official agenda announcement in a new tab and keeps internal cards in the current tab', async () => {
    const external = 'https://pflmma.com/news/mvp-dubai'
    const cards = [
      { id: 'lyon', name: 'PFL Lyon', path: '/pfl/events?q=PFL+Lyon' },
      { id: 'dubai', name: 'Jake Paul vs. Cédric Doumbé', path: external, promotion_label: 'MVP' },
    ].map((card) => ({ ...card, org: 'pfl', date: '2099-01-17', upcoming: true }))
    routes['/mma/agenda'] = { total: cards.length, events: cards }
    try {
      renderAt('/mma?org=pfl')
      const announcement = await screen.findByRole('link', { name: cards[1].name })
      expect(announcement).toHaveAttribute('href', external)
      expect(announcement).toHaveAttribute('target', '_blank')
      expect(announcement).toHaveAttribute('rel', 'noopener noreferrer')
      expect(screen.getByRole('link', { name: /^PFL Lyon$/ })).not.toHaveAttribute('target')
    } finally {
      delete routes['/mma/agenda']
    }
  })

  it('keeps the Brazilian broadcast independent of the selected time zone', async () => {
    const event = { id: 'brazil-broadcast', org: 'one', name: 'Brazilian broadcast card', path: '/one/events',
      date: '2099-01-02', starts_at: '2099-01-02T01:30:00+00:00', venue_time_zone: 'Asia/Tokyo', upcoming: true,
      broadcast_url: 'https://example.test/brazil' }
    localStorage.setItem('vektor:watch-market', 'BR')
    routes['/mma/agenda'] = { events: [event], total: 1 }
    try {
      renderAt('/mma')
      expect(screen.getByRole('combobox', { name: 'Broadcast country' })).toHaveValue('BR')
      const link = await screen.findByRole('link', { name: 'Where to watch' })
      expect(link).toHaveAttribute('href', event.broadcast_url)
      expect(screen.getByText(/10:30 AM.*local time/i)).toHaveAttribute('datetime', event.starts_at)
      expect(screen.getByRole('heading', { name: /January 2, 2099/ })).toBeVisible()
      await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Time zone' }), 'America/Sao_Paulo')
      expect(await screen.findByText(/10:30 PM/i)).toHaveAttribute('datetime', event.starts_at)
      expect(screen.getByRole('heading', { name: /January 1, 2099/ })).toBeVisible()
      expect(screen.getByRole('combobox', { name: 'Broadcast country' })).toHaveValue('BR')
    } finally {
      localStorage.removeItem('vektor:formats')
      localStorage.removeItem('vektor:watch-market')
      delete routes['/mma/agenda']
    }
  })

  it('offers Premium beside the free prediction and opens the sign-in form', async () => {
    renderAt('/predictor?a=Alpha+One&b=Beta+Two')
    await userEvent.click(await screen.findByText('Unlock the full analysis'))
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Compare 3 and 5 rounds' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /See every factor/ })).not.toBeInTheDocument()
  })

  it('the home page shows the model pick next to the upcoming fights', async () => {
    renderAt('/home')
    expect(
      await screen.findByRole('img', { name: /The model gives Gamma Three a 72% chance of winning/i }, { timeout: 10000 }),
    ).toBeInTheDocument()
  })

  it('latest news links out to the original story', async () => {
    renderAt('/events')
    const link = await screen.findByRole('link', { name: /Alpha One retains the title/i }, { timeout: 10000 })
    expect(link).toHaveAttribute('href', 'https://www.espn.com/ufc/story/1')
  })

  it('clicking a ranked fighter opens their profile in place', async () => {
    renderAt('/rankings')
    await userEvent.click(await screen.findByRole('button', { name: /Beta Two, rank 1/i }, { timeout: 10000 }))
    await waitFor(() => expect(screen.getByRole('button', { name: /close performance profile/i })).toBeInTheDocument())
  })

  it.each([
    ['pt-BR', 'P4P (peso por peso)', 'Masculino', 'Feminino'],
    ['es-419', 'P4P (libra por libra)', 'Masculino', 'Femenino'],
    ['fr-FR', 'Livre pour livre (P4P)', 'Masculin', 'Féminin'],
  ])('switches between localized UFC pound-for-pound buttons in %s', async (locale, tab, men, women) => {
    await i18n.changeLanguage(locale)
    renderAt('/rankings')
    await userEvent.click(await screen.findByRole('button', { name: tab }))
    const masculine = await screen.findByRole('button', { name: men })
    const feminine = screen.getByRole('button', { name: women })
    expect(masculine).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(feminine)
    expect(feminine).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(masculine)
    expect(masculine).toHaveAttribute('aria-pressed', 'true')
  })

  it('uses the rankings source date and describes an unchanged official check', async () => {
    const previous = routes['/data-info']
    routes['/data-info'] = { ...previous as object, refresh: [
      { source: 'espn', last_success: '2026-12-16' },
      { source: 'rankings', last_success: '2026-12-15', failing_since: null },
    ] }
    try {
      renderAt('/rankings')
      expect(await screen.findByText('Dec 15, 2026')).toHaveAttribute('datetime', '2026-12-15')
      expect(await screen.findByText('Positions unchanged at the last check')).toBeVisible()
    } finally {
      routes['/data-info'] = previous
    }
  })

  it('the multi-division tab opens a champion and lists every title fight', async () => {
    renderAt('/champions?view=records')
    await userEvent.click(await screen.findByRole('button', { name: /^multi-division champions$/i }, { timeout: 10000 }))
    await userEvent.click(await screen.findByRole('button', { name: /view title fights/i }, { timeout: 10000 }))
    expect(await screen.findByText('Won title')).toBeInTheDocument()
  })

  it('a division keeps its past champions in a collapsed timeline until it is opened', async () => {
    renderAt('/champions')
    const toggle = await screen.findByRole('button', { name: /lightweight title history/i }, { timeout: 10000 })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('region', { name: 'Lightweight: every champion' })).not.toBeInTheDocument()
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByRole('region', { name: 'Lightweight: every champion' })).toHaveTextContent('Omega Nine')
    expect(screen.getByText(/1 defense · Lost the belt/)).toBeInTheDocument()
  })

  it('the track record says which picks came from the earlier version of the model', async () => {
    renderAt('/track-record')
    expect(await screen.findByText(/saved before 2026-10-20, by an earlier version of the model/i, undefined, { timeout: 10000 })).toBeInTheDocument()
  })

  it('the track record counts each model apart once a newer one has made picks', async () => {
    renderAt('/track-record')
    expect(await screen.findByText('Live picks by model', undefined, { timeout: 10000 })).toBeInTheDocument()
    expect(screen.getByText('First model')).toBeInTheDocument()
    expect(screen.getByText('1 of 2 right (50%), 1 still to be settled.')).toBeInTheDocument()
    expect(screen.getByText('Pre-fight model')).toBeInTheDocument()
    expect(screen.getByText('1 picks saved, none settled yet.')).toBeInTheDocument()
    expect(screen.getByText(/saved by the pre-fight model, in use since 2026-11-10/)).toBeInTheDocument()
  })

  it('the track record scores the percentages of each model apart, so an older model is not blamed on the one in use', async () => {
    const saved = routes['/track-record']
    const band = (label: string, fights: number, average_confidence: number, accuracy: number) => ({ label, fights, average_confidence, accuracy })
    routes['/track-record'] = {
      ...(saved as object),
      resolved: 4, correct: 2, accuracy: 0.5, accuracy_low: 0.15, accuracy_high: 0.85, average_confidence: 0.7, brier: 0.27, bands: [band('70-80%', 4, 0.7, 0.5)],
      models: [
        { model: 'current', label: 'First model', since: '2026-10-15', logged: 2, resolved: 2, correct: 0, accuracy: 0, average_confidence: 0.75, brier: 0.36, accuracy_low: 0, accuracy_high: 0.66, bands: [band('70-80%', 2, 0.75, 0)] },
        { model: 'prefight', label: 'Pre-fight model', since: '2026-11-10', logged: 2, resolved: 2, correct: 2, accuracy: 1, average_confidence: 0.62, brier: 0.15, accuracy_low: 0.34, accuracy_high: 1, bands: [band('60-70%', 2, 0.62, 1)] },
      ],
    }
    try {
      renderAt('/track-record')
      expect(await screen.findByText(/75% average confidence over 2 fights, 0% right\. .*did worse than a coin flip/, undefined, { timeout: 10000 })).toBeInTheDocument()
      expect(screen.getByText(/62% average confidence over 2 fights, 100% right\. .*lower is better/)).toBeInTheDocument()
      expect(screen.queryByText(/the live percentages have done worse than a coin flip/)).not.toBeInTheDocument()
      expect(screen.getByText('Live picks: when the model says X%, how often is it right? (pre-fight model)')).toBeInTheDocument()
      expect(screen.getByText('Live picks: when the model says X%, how often is it right? (first model)')).toBeInTheDocument()
      expect(screen.getByText('This model is no longer in use; its picks stay as they were shown.')).toBeInTheDocument()
    } finally {
      routes['/track-record'] = saved
    }
  })

  it('an event page shows the results next to the saved picks, how many were right, and the events around it', async () => {
    renderAt('/events/ufc-900-alpha-vs-beta')
    expect(await screen.findByRole('heading', { level: 1, name: 'UFC 900: Alpha vs. Beta' }, { timeout: 10000 })).toBeInTheDocument()
    const recap = screen.getByRole('region', { name: 'Card recap' })
    expect(within(recap).getByText('1 of 2 scored picks')).toBeInTheDocument()
    expect(screen.getByText('Card completed')).toBeInTheDocument()
    expect(within(recap).queryByText('Biggest surprise for the model')).not.toBeInTheDocument()
    for (const name of ['Main card', 'Prelims', 'Other fights']) expect(screen.getByRole('region', { name })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'See the pre-fight prediction' })[0]).toHaveAttribute('href', '/fight/alpha-one-vs-beta-two?event=ufc-900-alpha-vs-beta')
    expect(screen.getByRole('link', { name: /Previous event.*UFC 899: Older/ })).toHaveAttribute('href', '/events/ufc-899-older')
    expect(screen.getByRole('link', { name: /Next event.*UFC 901: Next/ })).toHaveAttribute('href', '/events/ufc-901-next')
  })

  it('highlights the strongest high-confidence miss with a winner', async () => {
    const original = routes['/events/ufc-900-alpha-vs-beta'] as EventPage
    const [main, prelim, pending] = original.fights
    const path = '/events/ufc-misses-test'
    routes[path] = {
      ...original,
      fights: [
        { ...main, pick: { predicted_winner: 'Beta Two', confidence: 0.7, correct: false } },
        { ...prelim, pick: { predicted_winner: 'Gamma Three', confidence: 0.82, correct: false } },
        { ...pending, pick: { predicted_winner: pending.fighter_1, confidence: 0.95, correct: false } },
      ],
    }
    try {
      renderAt(path)
      const review = await screen.findByRole('region', { name: 'Card recap' })
      expect(within(review).getByText('Biggest surprise for the model')).toBeInTheDocument()
      expect(within(review).getByRole('link', { name: 'Delta Four beat Gamma Three' })).toBeInTheDocument()
      expect(within(review).getByText('Pick · Gamma Three (82%)')).toBeInTheDocument()
      expect(within(review).queryByText(/Beta Two \(70%\)/)).not.toBeInTheDocument()
    } finally {
      delete routes[path]
    }
  })

  it('an event address that names no event is a page not found', async () => {
    renderAt('/events/ufc-0-nothing')
    expect(await screen.findByText(/page not found|doesn’t exist|does not exist/i, undefined, { timeout: 10000 })).toBeInTheDocument()
  })

  it('shows the saved pre-fight explanation beside the official result, with a separate simulator link', async () => {
    const path = '/events/ufc-900-alpha-vs-beta'
    const original = routes[path] as EventPage
    const [fight, ...rest] = original.fights
    routes[path] = {
      ...original,
      fights: [{
        ...fight,
        pick: {
          ...fight.pick!,
          model: 'prefight2',
          logged_at: '2026-11-05',
          snapshot: {
            fighter_a: fight.fighter_1,
            fighter_b: fight.fighter_2,
            factors: [{
              key: 'age_diff', feature: 'Age difference', impact: fight.fighter_1,
              explanation: 'Younger.', magnitude: 0.12, value_a: 28, value_b: 35,
            }],
          },
        },
      }, ...rest],
    }
    try {
      renderAt('/fight/alpha-one-vs-beta-two?event=ufc-900-alpha-vs-beta')
      expect(await screen.findByText('Alpha One · 71%')).toBeInTheDocument()
      expect(screen.getByText('Model version · prefight2')).toBeInTheDocument()
      expect(screen.getByText('Official result')).toBeInTheDocument()
      expect(screen.getByText('Age difference')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Simulate today' })).toHaveAttribute('href', '/predictor?a=Alpha+One&b=Beta+Two&record=ufc-900-alpha-vs-beta')
    } finally {
      routes[path] = original
    }
  })

  it('shows both sides of a saved pick and opens the recorded explanation on demand', async () => {
    const existing = routes['/events/ufc-900-alpha-vs-beta'] as EventPage
    const path = '/events/ufc-upcoming-test'
    routes[path] = {
      ...existing,
      slug: 'ufc-upcoming-test',
      name: 'UFC 900: Alpha One vs. Beta Two',
      status: 'upcoming',
      date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      decided: 0,
      total: 2,
      fights: [
        { ...existing.fights[1], outcome: 'pending', winner: null, pick: null },
        { ...existing.fights[0], outcome: 'pending', winner: null, pick: { predicted_winner: 'Beta Two', confidence: 0.585, correct: null, snapshot: {
          fighter_a: 'Alpha One', fighter_b: 'Beta Two',
          factors: [{ feature: 'Recorded factor', impact: 'Beta Two', explanation: 'Recorded before the fight.', magnitude: 0.2 }],
        } } },
      ],
    }
    try {
      renderAt(path)
      const card = await screen.findByRole('region', { name: 'Card predictions' })
      const shortcuts = within(card).getByRole('navigation', { name: 'Card sections' })
      expect(within(shortcuts).getByRole('link', { name: 'Main event' })).toHaveAttribute('href', '#fight-card-headliner')
      expect(within(shortcuts).getByRole('link', { name: 'Prelims' })).toHaveAttribute('href', '#fight-card-prelims')
      expect(within(card).getByText('Prediction pending')).toBeInTheDocument()
      const simulation = screen.getByRole('link', { name: 'Simulate the main event' })
      expect(screen.queryByRole('link', { name: 'My picks' })).not.toBeInTheDocument()
      expect(simulation).toHaveAttribute('href', '/predictor?a=Alpha+One&b=Beta+Two&event=UFC+900%3A+Alpha+One+vs.+Beta+Two&record=ufc-upcoming-test')
      const button = within(card).getByRole('button', { name: 'Why this prediction?' })
      const fight = within(button.closest('li')!)
      expect(fight.getByRole('heading', { name: 'Main event' })).toBeInTheDocument()
      expect(fight.getByText('Alpha One').parentElement).toHaveTextContent('41%')
      expect(fight.getByText('Beta Two').parentElement).toHaveTextContent('59%')
      expect(button).toHaveAttribute('aria-expanded', 'false')
      expect(fight.queryByRole('link', { name: 'See the fight analysis' })).not.toBeInTheDocument()
      await userEvent.click(button)
      expect(button).toHaveAttribute('aria-expanded', 'true')
      expect(await fight.findByText('Recorded factor')).toBeVisible()
      expect(fight.queryByText('Age difference')).not.toBeInTheDocument()
      expect(fight.getByRole('link', { name: 'Simulate today' })).toHaveAttribute('href', '/predictor?a=Alpha+One&b=Beta+Two&record=ufc-upcoming-test')
      expect(fight.getByRole('link', { name: 'See the fight analysis' })).toHaveAttribute('href', '/fight/alpha-one-vs-beta-two?event=ufc-upcoming-test')
      await userEvent.click(button)
      expect(fight.getByText('Recorded factor')).not.toBeVisible()
    } finally {
      delete routes[path]
    }
  })

  it('a UFC result links to the page of its event', async () => {
    renderAt('/results')
    expect(await screen.findByRole('link', { name: 'UFC 900: Alpha vs. Beta' }, { timeout: 10000 })).toHaveAttribute('href', '/events/ufc-900-alpha-vs-beta')
  })

  it('the track record says how many saved picks do not count, and offers no way to change it', async () => {
    renderAt('/track-record')
    expect(await screen.findByText(/^2 saved picks do not count/, undefined, { timeout: 10000 })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /sync/i })).not.toBeInTheDocument()
  })

  it('the data page dates each source and says which one is failing', async () => {
    renderAt('/data')
    expect(await screen.findByText('Gyms (FightHub)', undefined, { timeout: 10000 })).toBeInTheDocument()
    expect(screen.getByText('Updates failing since October 3, 2026')).toBeInTheDocument()
    expect(screen.getByText(/newest UFC fight with a result is from October 4, 2026/)).toBeInTheDocument()
  })

  it('the track record compares the model with simple rules and shows its back-tested calibration', async () => {
    renderAt('/track-record')
    expect(await screen.findByText('The model and simpler methods', undefined, { timeout: 10000 })).toBeInTheDocument()
    expect(screen.getByText('Pick at random')).toBeInTheDocument()
    expect(screen.getByText(/Back-test: when the model says X%/)).toBeInTheDocument()
  })

  it('a matchup built on thin data says so next to the percentage', async () => {
    renderAt('/matchup-intelligence?a=Alpha%20One&b=Beta%20Two')
    const note = await screen.findByLabelText('Data behind this prediction', undefined, { timeout: 10000 })
    expect(note).toHaveTextContent(/thin data/i)
    expect(note).toHaveTextContent(/Beta Two has only 2 recorded fights/)
  })

  it('the upcoming fights can be filtered by the favorite’s chance, from the address or from the page', async () => {
    renderAt('/events?chance=clear')
    expect(await screen.findByText('1 fight found', undefined, { timeout: 10000 })).toBeInTheDocument()
    expect(screen.getByText('Gamma Three')).toBeInTheDocument() // 72%
    expect(screen.queryByText('Beta Two')).not.toBeInTheDocument() // the other fight of the card has no pick

    await userEvent.selectOptions(screen.getByRole('combobox', { name: /favorite.s chance/i }), 'even')
    expect(await screen.findByText('0 fights found')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.queryByText(/fights? found/)).not.toBeInTheDocument()
  })

  it('a shared matchup shows the result before the corners, and says in words what weighed', async () => {
    renderAt('/matchup-intelligence?a=Alpha%20One&b=Beta%20Two')
    const words = await screen.findByRole('heading', { name: 'Main reason' }, { timeout: 10000 })
    expect(screen.getByText(/What weighs most for Alpha One: age difference\. Alpha One is 28; Beta Two is 36\./)).toBeInTheDocument()
    expect(screen.getAllByText('Alpha One is 28; Beta Two is 36.')).toHaveLength(1)
    // The result names the corners too; the corner pickers are the last "Red corner" on the page.
    const corner = screen.getAllByText('Red corner').at(-1)!
    expect(words.compareDocumentPosition(corner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('distinguishes a current simulation from the saved event prediction and official result', async () => {
    renderAt('/predictor?a=Alpha+One&b=Beta+Two&record=ufc-900-alpha-vs-beta')
    expect(await screen.findByText('Current simulation', undefined, { timeout: 10000 })).toBeInTheDocument()
    const record = await screen.findByRole('region', { name: 'Event record' })
    expect(within(record).getByText('Pre-fight prediction')).toBeInTheDocument()
    expect(within(record).getByText('Official result')).toBeInTheDocument()
  })

  it('with no fight chosen the two pickers are shown and the result is absent', async () => {
    renderAt('/predictor')
    expect(await screen.findByRole('button', { name: /red corner: search fighter/i }, { timeout: 10000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /blue corner: search fighter/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'See the prediction' })).toBeDisabled()
    expect(screen.queryByRole('heading', { name: 'Estimated win chance' })).not.toBeInTheDocument()
  })

  it('a division can be run as a round robin, with the full grid under the standings', async () => {
    renderAt('/rankings')
    await userEvent.click(await screen.findByRole('button', { name: /run the round robin/i }, { timeout: 10000 }))
    const section = await screen.findByLabelText('Division round robin')
    expect(await screen.findByText('1. Alpha One')).toBeInTheDocument()
    expect(section).toHaveTextContent('65%')
    expect(screen.getByRole('table')).toHaveTextContent(/Chance that the fighter in the row beats/)
  })

  it('the model page says its metrics could not be reproduced', async () => {
    renderAt('/model')
    expect(await screen.findByLabelText('About these metrics', undefined, { timeout: 10000 })).toHaveTextContent(/could not be reproduced/i)
  })

  it('the model page shows the accuracy measured on recent fights, not the one in the model file', async () => {
    renderAt('/model')
    expect(await screen.findByText('62.2%', undefined, { timeout: 10000 })).toBeInTheDocument()
    expect(screen.getByText(/Accuracy \(1,752 recent fights\)/)).toBeInTheDocument()
    expect(screen.queryByText('75.0%')).not.toBeInTheDocument()  // the reported figure (fixture: 0.75) is not shown as a result
  })

  it('an unknown address shows the not-found page', async () => {
    renderAt('/nothing-here')
    expect(await screen.findByRole('heading', { name: /page not found/i })).toBeInTheDocument()
  })
})

it('limits UFC cards to three fights and keeps the full card and reports reachable', async () => {
  await i18n.changeLanguage('en-US')
  const original = routes['/events/upcoming'] as import('../shared/types/api').EventSummary[]
  const card = original[0]
  const fights = [...card.fights, ...card.fights.map((f,i)=>({...f,fighter_1:'Test '+i,fighter_2:'Other '+i}))]
  routes['/events/upcoming'] = [{...card, fights, fight_count: fights.length}]
  try {
    renderAt('/events')
    const toggle = await screen.findByRole('button',{name:/UFC 900: Alpha vs. Beta/},{timeout:10000})
    await userEvent.click(toggle)
    const panel=within(toggle.closest('li')!)
    expect(panel.getAllByRole('link',{name:'Vektor Fight Report'})).toHaveLength(3)
    await userEvent.click(panel.getByRole('button',{name:/See full card/}))
    expect(panel.getAllByRole('link',{name:'Vektor Fight Report'})).toHaveLength(4)
    await userEvent.click(panel.getByRole('button',{name:/Show only 3 fights/}))
    expect(panel.getAllByRole('link',{name:'Vektor Fight Report'})).toHaveLength(3)
  } finally {
    routes['/events/upcoming']=original
  }
})
