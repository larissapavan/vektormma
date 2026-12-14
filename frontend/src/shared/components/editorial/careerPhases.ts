import type { ByLang } from '../../../i18n/lang'
import { isKnockout, isSubmission } from '../../data/eventText'
import { normalizeFighterName } from '../../hooks/useFighterImages'
import type { FighterProfile, FightRecord } from '../../types/api'
import { careerMilestones, copy } from './careerMilestones'

export interface CareerPhase {
  id: string
  period: string
  title: ByLang
  story: ByLang
  wins: number
  losses: number
  total: number
  finishRate: number | null
  keyBouts: FightRecord[]
}

function titleFight(fight: FightRecord) {
  return Boolean(fight.title_fight || fight.interim_title || fight.bmf_title)
}

function describeFight(name: string, fight: FightRecord): ByLang {
  const { opponent, event_name: event, result } = fight
  if (result === 'win') return copy(
    `${name} venceu ${opponent} no ${event}.`,
    `${name} beat ${opponent} at ${event}.`,
    `${name} a battu ${opponent} à l’événement ${event}.`,
    `${name} venció a ${opponent} en ${event}.`,
  )
  if (result === 'loss') return copy(
    `${name} perdeu para ${opponent} no ${event}.`,
    `${name} lost to ${opponent} at ${event}.`,
    `${name} a perdu contre ${opponent} à l’événement ${event}.`,
    `${name} perdió ante ${opponent} en ${event}.`,
  )
  return copy(
    `${name} enfrentou ${opponent} no ${event}.`,
    `${name} fought ${opponent} at ${event}.`,
    `${name} a affronté ${opponent} à l’événement ${event}.`,
    `${name} se enfrentó a ${opponent} en ${event}.`,
  )
}

const boutNotes: Partial<Record<string, ByLang>> = {
  '2010-08-01:darren elkins': copy('Estreia no UFC, com finalização no primeiro round.', 'UFC debut, won by first-round submission.', 'Débuts à l’UFC, avec une soumission au premier round.', 'Debut en la UFC, con victoria por sumisión en el primer asalto.'),
  '2021-05-15:michael chandler': copy('Conquista do cinturão vago dos leves.', 'Won the vacant lightweight belt.', 'Conquête du titre vacant des poids légers.', 'Conquista del título vacante del peso ligero.'),
  '2021-12-11:dustin poirier': copy('Primeira defesa do cinturão dos leves.', 'First lightweight title defense.', 'Première défense du titre des poids légers.', 'Primera defensa del título del peso ligero.'),
  '2026-03-07:max holloway': copy('Vitória na revanche e conquista do BMF.', 'Won the rematch and the BMF belt.', 'Victoire lors de la revanche et conquête du titre BMF.', 'Victoria en la revancha y conquista del cinturón BMF.'),
  '2026-12-12:diego lopes': copy('Perdeu o cinturão BMF no UFC 335.', 'Lost the BMF belt at UFC 335.', 'Perte de la ceinture BMF à l’UFC 335.', 'Perdió el cinturón BMF en UFC 335.'),
}

function editorialNote(fighter: string, bout: FightRecord) {
  return normalizeFighterName(fighter) === 'charles oliveira'
    ? boutNotes[`${bout.date}:${normalizeFighterName(bout.opponent)}`] : undefined
}

export function careerBoutNote(fighter: string, bout: FightRecord): ByLang | undefined {
  return editorialNote(fighter, bout) ?? (bout.bmf_title
    ? copy('Disputa pelo cinturão BMF.', 'BMF title bout.', 'Combat pour la ceinture BMF.', 'Pelea por el cinturón BMF.')
    : bout.interim_title
      ? copy('Disputa pelo cinturão interino.', 'Interim title bout.', 'Combat pour le titre intérimaire.', 'Pelea por el título interino.')
      : bout.title_fight
        ? copy('Disputa de cinturão.', 'Title bout.', 'Combat pour le titre.', 'Pelea por el título.')
        : undefined)
}

export function buildCareerPhases(profile: FighterProfile, fights: FightRecord[]): CareerPhase[] {
  const sorted = fights.filter((fight) => fight.is_ufc !== false && fight.date)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  if (!sorted.length) return []

  const authored = new Map((careerMilestones[normalizeFighterName(profile.name)] ?? []).flatMap((milestone) => {
    const index = sorted.findIndex((fight) => fight.date === milestone.date &&
      normalizeFighterName(fight.opponent) === normalizeFighterName(milestone.opponent) && fight.result === 'win')
    return index < 0 ? [] : [[index, milestone] as const]
  }))
  const firstTitle = sorted.findIndex(titleFight)
  const firstBmf = sorted.findIndex((fight) => fight.bmf_title)
  const starts = new Set([0, ...authored.keys()])
  if (firstTitle > 0) starts.add(firstTitle)
  if (firstBmf > 0) starts.add(firstBmf)
  if (starts.size === 1 && sorted.length >= 6) starts.add(3)
  const boundaries = [...starts].sort((a, b) => a - b)

  return boundaries.map((start, index) => {
    const chunk = sorted.slice(start, boundaries[index + 1])
    const first = chunk[0]
    const startYear = first.date?.slice(0, 4)
    const endYear = chunk.at(-1)?.date?.slice(0, 4)
    const wins = chunk.filter((fight) => fight.result === 'win')
    const featured = [...new Set([
      first, ...chunk.filter((fight) => editorialNote(profile.name, fight)),
      ...chunk.filter(titleFight), ...chunk.slice(-2).reverse(),
    ])].slice(0, 3)
    const editorial = authored.get(start)
    const title = first.bmf_title
      ? copy('Disputas pelo BMF', 'BMF title fights', 'Combats pour le titre BMF', 'Peleas por el título BMF')
      : titleFight(first)
        ? copy('Disputas de título', 'Title fights', 'Combats pour le titre', 'Peleas por el título')
        : start === 0
          ? copy('Primeiras lutas registradas', 'First recorded UFC fights', 'Premiers combats recensés', 'Primeras peleas registradas')
          : copy('Outras lutas no UFC', 'Later UFC fights', 'Combats suivants à l’UFC', 'Otras peleas en la UFC')

    const opening = editorial?.story ?? describeFight(profile.name, first)
    const last = chunk.at(-1)
    const closing = last && last !== first && (!editorial || first.bmf_title)
      ? describeFight(profile.name, last)
      : null
    const story = closing ? copy(
      `${opening.pt} ${closing.pt}`,
      `${opening.en} ${closing.en}`,
      `${opening.fr} ${closing.fr}`,
      `${opening.es} ${closing.es}`,
    ) : opening

    return {
      id: `${first.date}-${index}`,
      period: startYear === endYear ? startYear ?? '' : `${startYear}–${endYear}`,
      title: editorial?.title ?? title,
      story,
      wins: wins.length,
      losses: chunk.filter((fight) => fight.result === 'loss').length,
      total: chunk.length,
      finishRate: wins.length ? Math.round(100 * wins.filter((fight) =>
        isKnockout(fight.method) || isSubmission(fight.method) || /^(?:KO|TKO|Finalização|Submission)\b/i.test(fight.method ?? ''),
      ).length / wins.length) : null,
      keyBouts: featured.slice(0, 3),
    }
  })
}
