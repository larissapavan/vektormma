import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import i18n from '../i18n'
import { respond } from './fixtures'

vi.mock('axios', () => {
  const instance = {
    get: async (url: string) => ({ data: respond(url) }),
    post: async () => ({ data: respond('/predict') }),
  }
  return { default: { create: () => instance }, create: () => instance }
})

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/cancelled-fights']}>
      <App />
    </MemoryRouter>,
  )
}

const card = async (name: RegExp) => within(await screen.findByRole('article', { name }, { timeout: 10000 }))

beforeEach(async () => {
  window.localStorage.clear()
  await i18n.changeLanguage('en-US')
})

describe('cancelled fights', () => {
  it('lists each fight with what happened to it, and the model is visible on load', async () => {
    renderPage()
    const fight = await card(/Alpha One vs\. Beta Two/)

    expect(fight.getByText('UFC 311', { exact: false })).toBeInTheDocument()
    expect(fight.getByText('Injury')).toBeInTheDocument()
    expect(fight.getByText(/if they fought today/i)).toBeInTheDocument()
    expect(fight.queryByRole('button', { name: /Alpha One|Beta Two/ })).not.toBeInTheDocument()
    expect(fight.getByRole('link', { name: 'Analyze the matchup' })).toHaveAttribute('href', '/predictor?a=Alpha%20One&b=Beta%20Two')

    const older = await card(/Old Timer vs\. Older Timer/)
    expect(older.getByText(/Booked 5 times/i)).toBeInTheDocument()
    expect(older.getByText('Event cancelled')).toBeInTheDocument()
  })

  it('links each fight to a search of it on r/MMA, opened in a new tab', async () => {
    renderPage()
    const fight = await card(/Alpha One vs\. Beta Two/)
    const link = fight.getByRole('link', { name: /Discuss on r\/MMA/i })
    expect(link).toHaveAttribute('href', 'https://www.reddit.com/r/MMA/search/?q=Alpha%20One%20Beta%20Two&restrict_sr=1&sort=top')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
  })

  it('explains why the model sits out when a fighter no longer competes', async () => {
    renderPage()
    const older = await card(/Old Timer vs\. Older Timer/)

    expect(older.getByText(/The model sits this one out/i)).toBeInTheDocument()
    expect(older.getByText(/Old Timer and Older Timer no longer compete in the UFC/i)).toBeInTheDocument()
  })

})
