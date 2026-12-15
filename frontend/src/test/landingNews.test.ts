import { expect, it } from 'vitest'
import { favoriteNews } from '../pages/landing/landingNews'
import type { Entry } from '../shared/data/watch'

it('shows the next announcement for a saved fighter and excludes past cards and unrelated fighters', () => {
  const today = '2026-12-15'
  const feed: Entry[] = [
    ['2026-12-14', 'one', 'bout', 'Ana Silva × Bia Costa', 'Yesterday'],
    ['2026-12-20', 'one', 'bout', 'Ana Silva × Another Fighter', 'Later'],
    ['2026-12-17', 'one', 'bout', 'Ana Silva × Bia Costa', 'Fight Night'],
    ['2026-12-17', 'pfl', 'bout', 'Ana Silva × Bia Costa', 'Different organization'],
  ]

  const news = favoriteNews([], feed, ['one|Ana Silva'], today)
  expect(news.map(({ kind, event, path }) => [kind, event, path])).toEqual([
    ['announced', 'Fight Night', '/one/events?q=Fight%20Night'],
    ['announced', 'Later', '/one/events?q=Later'],
  ])
})
