import { expect, it } from 'vitest'
import { bookingNews, favoriteNews, newsSnapshotKey, readNewsSnapshot, saveNewsSnapshot } from '../pages/landing/landingNews'
import type { Entry } from '../shared/data/watch'

it('shows the next announcement for a saved fighter and excludes past cards and unrelated fighters', () => {
  const today = '2026-12-15'
  const feed: Entry[] = [
    ['2026-12-14', 'one', 'bout', 'Ana Silva × Bia Costa', 'Yesterday'],
    ['2026-12-20', 'one', 'bout', 'Ana Silva × Another Fighter', 'Later'],
    ['2026-12-17', 'one', 'bout', 'Ana Silva × Bia Costa', 'Fight Night'],
    ['2026-12-17', 'pfl', 'bout', 'Ana Silva × Bia Costa', 'Different organization'],
  ]

  const news = favoriteNews([], bookingNews(feed, today), ['one|Ana Silva'], { feed: [] })
  expect(news.map(({ kind, event, path }) => [kind, event, path])).toEqual([
    ['announced', 'Fight Night', '/one/events?q=Fight%20Night'],
    ['announced', 'Later', '/one/events?q=Later'],
  ])
})

it('shows a newly confirmed replacement to the followed opponent and ignores an already seen announcement', () => {
  const today = '2026-12-15'
  const announced: Entry = ['2026-12-20', 'ufc', 'bout', 'Ana Silva × Bia Costa', 'Fight Night']
  const replacement: Entry = ['2026-12-14', 'ufc', 'replacement', 'Bia Costa → Lia Santos', 'Ana Silva · Fight Night']
  const first = bookingNews([announced], today)
  const current = bookingNews([announced, replacement], today)

  expect(favoriteNews([], current, ['ufc|Ana Silva'], {})).toEqual([])
  const news = favoriteNews([], current, ['ufc|Ana Silva'], { feed: first.map((item) => item.id) })
  expect(news).toMatchObject([{ kind: 'replacement', replacement: ['Bia Costa', 'Lia Santos'], fighters: ['Ana Silva'] }])
})

it('retains the previous source snapshot when a load fails or temporarily drops an item', () => {
  localStorage.removeItem(newsSnapshotKey)
  try {
    const feed = bookingNews([['2026-12-20', 'ufc', 'bout', 'Ana Silva × Bia Costa', 'Fight Night']], '2026-12-15')
    saveNewsSnapshot(null, feed)
    saveNewsSnapshot([], null)
    saveNewsSnapshot(null, [])
    expect(readNewsSnapshot()).toEqual({ results: [], feed: [feed[0].id] })
  } finally {
    localStorage.removeItem(newsSnapshotKey)
  }
})
