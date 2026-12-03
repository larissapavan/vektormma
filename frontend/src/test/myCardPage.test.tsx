import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import i18n from '../i18n'
import { MY_CARD_KEY, OLD_PICKS_PREFIX, type MyPick } from '../shared/data/myCard'
import { respond } from './fixtures'

const api = vi.hoisted(() => ({ asked: [] as string[], failResults: false }))

vi.mock('axios', () => {
  const instance = {
    get: async (url: string) => {
      api.asked.push(url)
      if (api.failResults && url.includes('/results/recent')) throw new Error('down')
      return { data: respond(url) }
    },
    post: async () => ({ data: respond('/predict') }),
  }
  return { default: { create: () => instance }, create: () => instance }
})

const renderPage = (path = '/my-card') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
const kept = () => JSON.parse(window.localStorage.getItem(MY_CARD_KEY) ?? '[]') as MyPick[]
const keep = (picks: MyPick[]) => window.localStorage.setItem(MY_CARD_KEY, JSON.stringify(picks))
const past = (over: Partial<MyPick> = {}): MyPick => ({ event: 'UFC 900: Alpha vs. Beta', date: '2026-11-07', a: 'Alpha One', b: 'Beta Two', winner: 'Alpha One', model: null, result: null, ...over })
const find = (name: RegExp) => screen.findByRole('button', { name }, { timeout: 10000 })

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 25, 12) })
  window.localStorage.clear()
  api.asked = []
  api.failResults = false
  await i18n.changeLanguage('en-US')
})
afterEach(() => vi.useRealTimers())

describe('personal history', () => {
  it('keeps the old address read-only and shows no entry on the Events page', async () => {
    const view = renderPage()
    await screen.findByRole('heading', { name: 'Personal history' })
    expect(screen.queryByRole('button', { name: 'Gamma Three' })).not.toBeInTheDocument()
    expect(api.asked.some((url) => url.includes('/results/recent'))).toBe(false)
    view.unmount()

    renderPage('/events')
    await userEvent.click(await find(/UFC 900: Alpha vs\. Beta/))
    expect(screen.queryByRole('link', { name: /make your picks for the card/i })).not.toBeInTheDocument()
  })

  it('takes over the picks of the earlier window', async () => {
    const old = `${OLD_PICKS_PREFIX}UFC 900: Alpha vs. Beta`
    window.localStorage.setItem(old, JSON.stringify({ 'Gamma Three_Delta Four_1': 'Delta Four' }))
    renderPage()
    await waitFor(() => expect(kept()).toMatchObject([{winner: 'Delta Four'}]))
    expect(window.localStorage.getItem(old)).toBeNull()
    expect(kept()).toHaveLength(1)
  })

  it('copies the picks where the device has no share sheet', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    keep([past({ result: { outcome: 'win', winner: 'Alpha One' } })])
    renderPage()
    await user.click(await find(/^Share$/))
    expect(await screen.findByText('Text copied')).toBeInTheDocument()
    expect(writeText.mock.calls[0][0]).toMatch(/UFC 900[^]*I got 1 of 1 right[^]*\/en\/my-card$/)
  })
})

describe('the record', () => {
  it('shows an official result and a pending pick from the same card on the day of the event', async () => {
    keep([
      past({ date: '2026-11-25', model: { winner: 'Beta Two', probability: 0.65 }, result: { outcome: 'win', winner: 'Alpha One' } }),
      past({ date: '2026-11-25', a: 'Gamma Three', b: 'Delta Four', winner: 'Delta Four' }),
    ])
    renderPage()
    const summary = await screen.findByText(/1 of 1 correct/)
    expect(summary.closest('summary')).toHaveTextContent('1 fight pending')
    const result = within(summary.closest('details')!)
    expect(result.getAllByText('Official result')[0].nextElementSibling).toHaveTextContent('Alpha One')
    expect(result.getAllByText('Your pick')[0].nextElementSibling).toHaveTextContent('Alpha One right')
    expect(result.getAllByText('Model prediction')[0].nextElementSibling).toHaveTextContent('Beta Two (65%) wrong')
    expect(result.getByText('no result yet')).toBeInTheDocument()
  })

  it('checks past picks against the official results and the model’s saved picks', async () => {
    keep([past(), past({ a: 'Gamma Three', b: 'Delta Four', winner: 'Delta Four' }), past({ a: 'Eps Five', b: 'Zeta Six', winner: 'Eps Five' })])
    renderPage()
    const record = within((await screen.findByRole('heading', { name: 'Your record' }, { timeout: 10000 })).closest('section')!)
    expect(await record.findByText(/You and the model disagreed on one fight, and you got it right/)).toBeInTheDocument()
    expect(record.getAllByText('right')).toHaveLength(3)
    expect(record.getAllByText('wrong')).toHaveLength(1)
    expect(record.getByText('did not happen')).toBeInTheDocument() // still without a result 18 days on
    expect(kept().map((pick) => pick.result?.outcome)).toEqual(['win', 'win', 'void'])
    expect(api.asked.filter((url) => url === '/events')).toEqual([])
  })

  it('reads the archive for a pick older than the recent results', async () => {
    keep([past({ event: 'UFC 899: Past Card', date: '2026-09-01', winner: 'Beta Two', model: { winner: 'Alpha One', probability: 0.6 } })])
    renderPage()
    expect(await screen.findByText(/disagreed on one fight, and the model got it right/, undefined, { timeout: 10000 })).toBeInTheDocument()
    expect(kept()[0].result).toEqual({ outcome: 'win', winner: 'Alpha One' })
  })

  it('keeps the picks and says so when the results cannot be read', async () => {
    api.failResults = true
    keep([past()])
    renderPage()
    expect(await screen.findByText(/Your picks are still saved/, undefined, { timeout: 10000 })).toBeInTheDocument()
    expect(kept()).toHaveLength(1)
  })

  it('erases everything only after asking', async () => {
    const user = userEvent.setup()
    keep([past({ result: { outcome: 'win', winner: 'Alpha One' } })])
    renderPage()
    await user.click(await find(/erase all my picks/i))
    expect(kept()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: /erase everything/i }))
    await waitFor(() => expect(kept()).toEqual([]))
    expect(screen.queryByRole('heading', { name: 'Your record' })).toBeNull()
  })
})
