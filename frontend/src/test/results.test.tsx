import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { respond } from './fixtures'
import { getUpcomingEvents } from '../shared/services/api'

const requested: string[] = []
let staleApi = false
afterEach(() => { staleApi = false })

vi.mock('../seo/recentResults.json', async () => ({ default: [(await import('./fixtures')).publishedCard] }))

vi.mock('axios', () => {
  const instance = {
    get: async (url: string, options?: { params?: { days?: number } }) => {
      if (url === '/results/recent') requested.push(`days=${options?.params?.days}`)
      if (staleApi && url === '/results/recent') {
        return { data: { since: '2026-12-07', until: '2026-12-13', events: [], picks_resolved: 0, picks_correct: 0 } }
      }
      if (staleApi && url === '/events/upcoming') {
        return { data: [
          { name: 'UFC 335: Oliveira vs. Lopes', date: '2026-12-12', slug: 'ufc-335-oliveira-vs-lopes' },
          { name: 'Upcoming card', date: '2027-01-16' },
        ] }
      }
      if (staleApi && url === '/events/ufc-335-oliveira-vs-lopes') {
        return { data: { status: 'upcoming', decided: 0, total: 15 } }
      }
      return { data: respond(url) }
    },
    post: async () => ({ data: respond('/predict') }),
  }
  return { default: { create: () => instance }, create: () => instance }
})

function renderResults() {
  return render(
    <MemoryRouter initialEntries={['/results']}>
      <App />
    </MemoryRouter>,
  )
}

describe('the recent results page', () => {
  it('shows the entire published card even when the API still lists it as upcoming', async () => {
    staleApi = true
    renderResults()
    const user = userEvent.setup()
    const name = 'UFC 335: Oliveira vs. Lopes'
    const card = await screen.findByRole('link', { name }, { timeout: 10000 })
    expect(screen.getByText('3 fights')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Charles Oliveira' })).toHaveAttribute('href', '/athlete/charles-oliveira')
    const otherFights = screen.getByText('See the other fights', { exact: true })
    expect(otherFights.closest('details')).not.toHaveAttribute('open')
    await user.click(otherFights)
    expect(screen.getByRole('region', { name: 'Prelims' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Alex Pereira' })).toHaveAttribute('href', '/athlete/alex-pereira')
    expect(await getUpcomingEvents()).toEqual([{ name: 'Upcoming card', date: '2027-01-16' }])
    await user.click(card)
    expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument()
    expect(screen.getByText('Card completed')).toBeInTheDocument()
    expect(screen.getByText('3 fights')).toBeInTheDocument()
  })

  it('lists each event with its fights, how they ended and how the model did', async () => {
    renderResults()
    expect(await screen.findByText('UFC 900: Alpha vs. Beta', undefined, { timeout: 10000 })).toBeInTheDocument()
    expect(screen.getByText('Knockout (Punches) · R1 · 2:10', { exact: false })).toBeInTheDocument()
    expect(screen.getByText('2 of 3 fights decided')).toBeInTheDocument() // one bout has no result yet
    expect(screen.getByText(/No result yet/)).toBeVisible()
    // The period's numbers sit in the page header, beside the title.
    const summary = screen.getByRole('heading', { level: 1, name: 'Recent results' }).closest('header')!
    expect(within(summary).getByText('50%')).toBeInTheDocument()
    expect(within(summary).getByText('1 of 2')).toBeInTheDocument()
  })

  it('shows UFC events only, and counts only their fights', async () => {
    renderResults()
    await screen.findByText('UFC 900: Alpha vs. Beta', undefined, { timeout: 10000 })
    expect(screen.queryByText('Rizin 99')).toBeNull()
    const summary = screen.getByRole('heading', { level: 1, name: 'Recent results' }).closest('header')!
    // The API's own total (2 of 3) includes the RIZIN pick; the page counts the UFC's 1 of 2.
    expect(within(summary).getByText('1 of 2')).toBeInTheDocument()
  })

  it('marks the model pick as right or wrong once the fight has a winner', async () => {
    renderResults()
    await screen.findByText('UFC 900: Alpha vs. Beta', undefined, { timeout: 10000 })
    expect(screen.getByText('right')).toBeVisible()
    expect(screen.getByText('wrong')).toBeVisible()
  })

  it('asks for a wider window when the visitor picks one', async () => {
    renderResults()
    await screen.findByText('UFC 900: Alpha vs. Beta', undefined, { timeout: 10000 })
    expect(requested).toContain('days=7')
    await userEvent.click(screen.getByRole('button', { name: 'Last 14 days' }))
    await screen.findByText('UFC 900: Alpha vs. Beta')
    expect(requested).toContain('days=14')
    expect(screen.getByRole('button', { name: 'Last 14 days' })).toHaveAttribute('aria-pressed', 'true')
  })
})
