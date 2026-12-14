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
