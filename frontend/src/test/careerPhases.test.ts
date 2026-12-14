import { describe, expect, it } from 'vitest'
import { buildCareerPhases } from '../shared/components/editorial/careerPhases'
import type { FighterProfile, FightRecord } from '../shared/types/api'

const profile = (name: string) => ({ name } as FighterProfile)
const fight = (date: string, opponent: string, overrides: Partial<FightRecord> = {}): FightRecord => ({
  date, opponent, result: 'win', event_name: 'UFC', weight_class: null, method: 'SUB',
  method_detail: null, round: 1, time: null, is_ufc: true, ...overrides,
})

describe('career chapters', () => {
  it('starts Charles Oliveira’s UFC story at his debut, and anchors his title chapter to Chandler', () => {
    const phases = buildCareerPhases(profile('Charles Oliveira'), [
      fight('2008-03-15', 'Regional opponent', { is_ufc: false }),
      fight('2010-08-01', 'Darren Elkins'),
      fight('2021-05-15', 'Michael Chandler', { title_fight: true, method: 'KO/TKO' }),
      fight('2021-12-11', 'Dustin Poirier', { title_fight: true }),
    ])
    expect(phases[0]).toMatchObject({ period: '2010', total: 1 })
    expect(phases[0].story.pt).toContain('Darren Elkins')
    for (const story of Object.values(phases[1].story)) expect(story).toContain('Dustin Poirier')
    expect(phases[1].finishRate).toBe(100)
  })

  it('uses the recorded fight for a fighter without an editorial chapter', () => {
    const [phase] = buildCareerPhases(profile('Example Fighter'), [
      fight('2021-05-15', 'Opponent Name', { result: 'loss', event_name: 'UFC 262' }),
    ])
    expect(phase.story.en).toBe('Example Fighter lost to Opponent Name at UFC 262.')
    expect(phase.story.pt).toBe('Example Fighter perdeu para Opponent Name no UFC 262.')
    expect(phase.finishRate).toBeNull()
    expect(buildCareerPhases(profile('Example Fighter'), [])).toEqual([])
  })
})
