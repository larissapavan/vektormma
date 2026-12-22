import { searchPeople } from '../shared/data/unified'
import { measure } from '../shared/data/measurements'
import { it, expect } from 'vitest'
import { expandFollows, findPerson, mergeBouts, professional, summary } from '../shared/data/unified'
import type { FightRecord } from '../shared/types/api'

const fight: FightRecord = {
  date: '2025-09-02',
  event_name: 'PFL',
  opponent: 'Renan Ferreira',
  method: 'KO/TKO',
  method_detail: null,
  result: 'win',
  weight_class: null,
  round: 1,
  time: '1:20',
  is_ufc: false,
  organization: 'Professional Fighters League',
}
it('counts the same fight once, retains title details and keeps rematches', () => {
  const rows = mergeBouts([
    ['ufc', [fight]],
    [
      'pfl',
      [
        { ...fight, date: '2025-09-03', title_fight: true },
        { ...fight, date: '2026-09-02', result: 'loss' },
        { ...fight, date: '2027-01-01', method: null, result: null },
      ],
    ],
  ])
  expect(rows).toHaveLength(2)
  expect(rows[1].title_fight).toBe(true)
  expect(summary(rows)).toMatchObject({ wins: 1, losses: 1 })
})
it('keeps other sports outside the MMA record', () => {
  const rows = mergeBouts([['one', [fight, { ...fight, discipline: 'Muay Thai' }]]])
  expect(rows).toHaveLength(2)
  expect(summary(rows).total).toBe(1)
})
it('matches verified aliases only within a source', () => {
  const index = { a: { photo: null, names: { one: 'A' }, aliases: [['one', 'B'] as ['one', string]] } }
  expect(findPerson(index, 'one', 'B')?.[0]).toBe('a')
  expect(findPerson(index, 'pfl', 'A')).toBeUndefined()
})
it('does not add records from separate sources or publish a smaller record than the known bouts', () => {
  const rows = mergeBouts([['pfl', [fight]]])
  const person = { names: { pfl: 'A' }, photo: null }
  const source = { source: 'pfl' as const, wins: 0, losses: 0, draws: 0, nc: 0, checked: '' }
  expect(professional({ ...person, records: [source] }, rows)).toBeUndefined()
  expect(
    professional(
      {
        ...person,
        records: [
          { ...source, wins: 5 },
          { ...source, wins: 5 },
        ],
      },
      rows,
    )?.wins,
  ).toBe(5)
})

it('shares a follow across verified names, without matching unrelated namesakes', () => {
  const directory = {
    a: { photo: null, names: { ufc: 'A', pfl: 'B' }, aliases: [['pfl', 'C'] as ['pfl', string]] },
  }
  expect(expandFollows({ 'pfl|C': '2026-01-01' }, directory)).toEqual({
    'ufc|A': '2026-01-01',
    'pfl|B': '2026-01-01',
    'pfl|C': '2026-01-01',
  })
  expect(expandFollows({ 'one|B': '2026-01-01' }, directory)).toEqual({ 'one|B': '2026-01-01' })
})

it('matches a mix of surname, nickname and verified spellings', () => {
  const directory = {
    charles: {
      names: { ufc: 'Charles Oliveira' },
      nick: ['Do Bronxs'],
      photo: null,
      spellings: ['Charles da Silva'],
    },
  }
  for (const term of ['Do Bronx', 'Charles do Bronx', 'Oliveira', 'Charles da Silva'])
    expect(searchPeople(directory, term)).toEqual(['charles'])
  expect(searchPeople(directory, 'Charles', 'one')).toEqual([])
})
it('converts profile dimensions consistently', () => {
  const units = { weight: 'kg', length: 'ft', date: 'auto', time: 'auto' }
  expect(measure(155, 'weight', units, 'pt-BR')).toBe('70,3 kg')
  expect(measure(178, 'height', units, 'en-US')).toBe('5′ 10″')
  expect(measure(188, 'reach', units, 'en-US')).toBe('74″')
  expect(measure(undefined, 'reach', units, 'en-US')).toBe('—')
})

import { rivalries, sharedOpponents } from '../shared/data/unified'
it('groups rematches and compares documented MMA only', () => {
  const a = { ...fight, promotion: 'PFL' }
  const b = { ...a, result: 'loss' as const }
  const kick = { ...a, discipline: 'Kickboxing' }
  expect(rivalries([a, b, kick])[0][1]).toHaveLength(2)
  expect(sharedOpponents([a, b], [b])[0]).toMatchObject({
    left: { wins: 1, losses: 1 },
    right: { wins: 0, losses: 1 },
  })
  expect(sharedOpponents([a], [kick])).toEqual([])
})

import { disputed, profileSlug } from '../shared/data/unified'
import { clearQueries, rememberQuery, recentQueries } from '../shared/data/searchHistory'
it('keeps redirects and typo matching scoped to the right person', () => {
  const directory = { charles: { names: { ufc: 'Charles Oliveira' }, photo: null, redirects: { old: [] } } }
  expect(profileSlug(directory, 'old')).toBe('charles')
  expect(profileSlug(directory, 'constructor')).toBeUndefined()
  expect(searchPeople(directory, 'Charles Oliveirra')).toEqual(['charles'])
  expect(searchPeople(directory, 'Oliviera')).toEqual(['charles'])
  expect(searchPeople(directory, 'Oliveirra', 'one')).toEqual([])
})
it('does not choose between conflicting records checked on the same date', () => {
  const row = { source: 'pfl' as const, checked: '2026-01-02', wins: 1, losses: 0, draws: 0, nc: 0 }
  const person = { names: { pfl: 'A' }, photo: null, records: [row, { ...row, source: 'ufc' as const, wins: 2 }] }
  expect(disputed(person)).toBe(true)
  expect(professional(person, [])).toBeUndefined()
})
it('keeps at most five distinct searches per session and supports clearing', () => {
  clearQueries()
  for (const q of ['aa', 'bb', 'cc', 'dd', 'ee', 'ff', 'BB']) rememberQuery(q)
  expect(recentQueries()).toEqual(['BB', 'ff', 'ee', 'dd', 'cc'])
  clearQueries()
  expect(recentQueries()).toEqual([])
})

it('resolves reviewed records while retaining old sources and flags later fights for review', () => {
  const row = { source: 'pfl' as const, checked: '2026-10-21', wins: 14, losses: 3, draws: 0, nc: 2 }
  const person = { names: { ufc: 'Tyrell Fortune' }, photo: null, records: [row, { ...row, wins: 18, nc: 0 }] }
  expect(disputed(person)).toBe(false)
  expect(professional(person, [])).toMatchObject({ wins: 18, losses: 4, nc: 2, total: 24 })
  expect(disputed(person, [{ ...fight, date: '2027-01-01', promotion: 'UFC' }])).toBe(true)
})

import { fighterRecords } from '../shared/components/FighterRecords'
import type { FighterProfile } from '../shared/types/api'

it.each([
  ['Aaron Pico', 15, 5, 0, 0],
  ['Cristiane Justino', 30, 2, 0, 1],
  ['Kai Kamaka III', 18, 9, 1, 0],
  ['Lucas Brennan', 11, 3, 0, 0],
  ['Ludovit Klein', 24, 6, 1, 0],
  ['Milos Janicic', 19, 4, 0, 0],
  ['Oumar Sy', 12, 3, 0, 0],
  ['Patricio Pitbull', 38, 9, 0, 0],
  ['Tyrell Fortune', 18, 4, 0, 2],
] as const)('uses the same professional record for %s in both views', (name, wins, losses, draws, nc) => {
  const expected = { wins, losses, draws, nc, total: wins + losses + draws + nc }
  expect(professional({ names: { ufc: name }, photo: null }, [])).toMatchObject(expected)
  expect(fighterRecords({ name } as FighterProfile).professional).toEqual(expected)
})

it('reconciles alternate spellings only for the reviewed bout and promotion', () => {
  const a = { ...fight, date: '2023-04-21', opponent: 'Sergei Bilostenniy' }
  const b = { ...a, opponent: 'Sergey Bilostenniy' }
  expect(mergeBouts([['bellator', [a, b]]])).toHaveLength(1)
  expect(mergeBouts([['bellator', [a]], ['pfl', [b]]])).toHaveLength(2)
  expect(mergeBouts([['bellator', [{ ...a, date: fight.date }, { ...b, date: fight.date }]]])).toHaveLength(2)
})

it('does not mix Sherdog totals with promotion stats or display stale records', () => {
  const rows = mergeBouts([['pfl', [fight]]])
  const record = { source: 'sherdog' as const, wins: 8, losses: 1, draws: 1, nc: 1, checked: '2026-01-01' }
  const person = { names: { pfl: 'A' }, photo: null, records: [record] }
  expect(professional(person, rows)?.total).toBe(11)
  expect(summary(rows).total).toBe(1)
  expect(professional(person, [{ ...rows[0], date: '2026-03-01' }])).toBeUndefined()
})

it('merges the reviewed nickname only on the corresponding date', () => {
  for (const date of ['2016-06-17', '2017-06-17']) {
    const rows = mergeBouts([
      ['ufc', [{ ...fight, date, opponent: 'Thiago Jambo Goncalves' }]],
      ['pfl', [{ ...fight, date, opponent: 'Thiago Goncalves' }]],
    ])
    expect(rows).toHaveLength(date === '2016-06-17' ? 1 : 2)
  }
})

it('labels exhibitions separately from professional results', async () => {
  const { disciplineLabel, nonMmaHint } = await import('../shared/data/orgFormat')
  expect(disciplineLabel('Exhibition', 'pt-BR')).toBe('Exibição')
  expect(nonMmaHint('en', 'Exhibition')).toContain('Excluded')
  expect(disciplineLabel('Amateur MMA', 'fr')).toBe('MMA amateur')
  expect(disciplineLabel('Boxing', 'es')).toBe('Boxeo')
})
