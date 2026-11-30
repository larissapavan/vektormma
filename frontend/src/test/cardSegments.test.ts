import { describe, expect, it } from 'vitest'

import { cardSegmentLabel, groupByCardSegment } from '../shared/data/cardSegments'

const fight = (name: string, card_segment?: string | null) => ({ name, card_segment })

describe('groupByCardSegment', () => {
  it('puts the main card first, then the prelims and early prelims, each in card order', () => {
    const groups = groupByCardSegment([fight('a', 'main'), fight('b', 'prelims'), fight('c', 'main'), fight('d', 'early_prelims')])
    expect(groups?.map((group) => [group.segment, group.fights.map((f) => f.name)])).toEqual([
      ['main', ['a', 'c']],
      ['prelims', ['b']],
      ['early_prelims', ['d']],
    ])
  })

  it('sends bouts with no part to a last group of other fights', () => {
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
