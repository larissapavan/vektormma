import { describe, expect, it } from 'vitest'

import { cardSegmentLabel, fightsInChronologicalOrder, fightsInDisplayOrder, groupByCardSegment } from '../shared/data/cardSegments'

const fight = (name: string, card_segment?: string | null) => ({ name, card_segment })

describe('groupByCardSegment', () => {
  it('puts the main card before the prelims and preserves bout order within each group', () => {
    const groups = groupByCardSegment([fight('a', 'main'), fight('b', 'prelims'), fight('c', 'main'), fight('d', 'early_prelims')])
    expect(groups?.map((group) => [group.segment, group.fights.map((f) => f.name)])).toEqual([
      ['main', ['a', 'c']],
      ['prelims', ['b']],
      ['early_prelims', ['d']],
    ])
  })

  it('keeps bouts with no part separate from the main card', () => {
    const groups = groupByCardSegment([fight('a', 'main'), fight('b', null), fight('c')])
    expect(groups?.map((group) => group.segment)).toEqual(['main', null])
    expect(cardSegmentLabel(null, 'pt')).toBe('Outras lutas')
  })

  it('leaves an older card, where no bout has a part, as one list', () => {
    expect(groupByCardSegment([fight('a'), fight('b', null)])).toBeNull()
  })

  it('names each part in every language', () => {
    expect(['pt', 'en', 'fr', 'es'].map((lang) => cardSegmentLabel('prelims', lang))).toEqual(['Card preliminar', 'Prelims', 'Carte préliminaire', 'Cartelera preliminar'])
  })
})

describe('fightsInChronologicalOrder', () => {
  const names = (fight: { name: string }) => ({ a: fight.name, b: `Against ${fight.name}` })

  it('reverses a UFC schedule from prelims to the headliner without mutating it', () => {
    const bouts = [fight('headliner', 'main'), fight('co-main', 'main'), fight('opener', 'prelims')]
    const ordered = fightsInChronologicalOrder('UFC Fight Night', bouts, names, true)
    expect(ordered.map(({ name }) => name)).toEqual(['opener', 'co-main', 'headliner'])
    expect(bouts[0].name).toBe('headliner')
  })

  it('preserves a completed card already in chronological order', () => {
    const bouts = [fight('opener', 'prelims'), fight('headliner', 'main')]
    expect(fightsInChronologicalOrder('UFC Fight Night', bouts, names)).toEqual(bouts)
  })
})

it('displays the same bout sequence for a schedule and its chronological results', () => {
  const bouts = [fight('headliner', 'main'), fight('co-main', 'main'), fight('opener', 'prelims')]
  const names = ({ name }: { name: string }) => ({ a: name, b: `Against ${name}` })
  expect(fightsInDisplayOrder('UFC Fight Night', bouts, names, true)).toEqual(bouts)
  expect(fightsInDisplayOrder('UFC Fight Night', [...bouts].reverse(), names)).toEqual(bouts)
})
