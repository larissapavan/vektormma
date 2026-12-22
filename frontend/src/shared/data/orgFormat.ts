import { preferredDate } from './measurements'
import { L, localeTag, uiLang, type UiLang } from '../../i18n/lang'
import type { OrgFighter, OrgFightResult } from '../types/api'
import { localizeCountryName, translateHometown } from './fightLabels'

const METHOD_NAMES: Record<UiLang, Record<string, string>> = {
  en: {
    'U-DEC': 'Unanimous decision',
    'S-DEC': 'Split decision',
    'M-DEC': 'Majority decision',
    DEC: 'Decision',
    'KO/TKO': 'Knockout',
    SUB: 'Submission',
    DQ: 'Disqualification',
    'NO CONTEST': 'No contest',
    Draw: 'Draw',
    Walkover: 'Walkover',
  },
  pt: {
    'U-DEC': 'Decisão unânime',
    'S-DEC': 'Decisão dividida',
    'M-DEC': 'Decisão majoritária',
    DEC: 'Decisão',
    'KO/TKO': 'Nocaute (KO/TKO)',
    SUB: 'Finalização',
    DQ: 'Desqualificação (DQ)',
    'NO CONTEST': 'Sem resultado (NC)',
    Draw: 'Empate',
    Walkover: 'W.O.',
  },
  fr: {
    'U-DEC': 'Décision unanime',
    'S-DEC': 'Décision partagée',
    'M-DEC': 'Décision majoritaire',
    DEC: 'Décision',
    'KO/TKO': 'KO/TKO',
    SUB: 'Soumission',
    DQ: 'Disqualification',
    'NO CONTEST': 'Sans résultat (NC)',
    Draw: 'Nul',
    Walkover: 'Forfait',
  },
  es: {
    'U-DEC': 'Decisión unánime',
    'S-DEC': 'Decisión dividida',
    'M-DEC': 'Decisión mayoritaria',
    DEC: 'Decisión',
    'KO/TKO': 'Nocaut (KO/TKO)',
    SUB: 'Sumisión',
    DQ: 'Descalificación (DQ)',
    'NO CONTEST': 'Sin resultado (NC)',
    Draw: 'Empate',
    Walkover: 'Walkover',
  },
}

export function formatMethod(method: string | null, detail?: string | null, language: string | boolean = false) {
  if (!method) return null
  const label = METHOD_NAMES[uiLang(language)][method] ?? method
  if (!detail) return label
  const strikes: Record<string, string> = {
    Punches: L(language, 'socos', 'Punches', 'coups de poing', 'puñetazos'),
    Punch: L(language, 'soco', 'Punch', 'coup de poing', 'puñetazo'),
    Elbows: L(language, 'cotoveladas', 'Elbows', 'coups de coude', 'codazos'),
    Elbow: L(language, 'cotovelada', 'Elbow', 'coup de coude', 'codazo'),
  }
  if (method === 'KO/TKO' && uiLang(language) === 'pt') return `KO/TKO · ${strikes[detail] ?? detail}`
  return `${label} (${strikes[detail] ?? detail})`
}

/** Where a profile link goes, for its label: ESPN and Sherdog by name, any other site by its address ("onefc.com"). */
export function profileSource(url: string | null | undefined, fallback: string): string {
  try {
    const host = new URL(url ?? '').hostname.replace(/^www\./, '')
    if (host.endsWith('espn.com')) return 'ESPN'
    if (host.endsWith('sherdog.com')) return 'Sherdog'
    return host || fallback
  } catch {
    return fallback
  }
}

/** The sport of a bout that is not MMA ("Muay Thai", "Kickboxing"...), or null for an MMA bout and for one whose source does not say. */
export function nonMmaDiscipline(discipline: string | null | undefined): string | null {
  const name = (discipline ?? '').trim()
  return name && name.toUpperCase() !== 'MMA' ? name : null
}

export function disciplineLabel(name: string, language: string | boolean) {
  switch (name.trim()) {
    case 'Amateur MMA': return L(language, 'MMA amador', 'Amateur MMA', 'MMA amateur', 'MMA amateur')
    case 'Exhibition': return L(language, 'Exibição', 'Exhibition', 'Exhibition', 'Exhibición')
    case 'Boxing': return L(language, 'Boxe', 'Boxing', 'Boxe', 'Boxeo')
    case 'Unconfirmed': return L(language, 'Modalidade a confirmar', 'Discipline pending', 'Discipline à confirmer', 'Modalidad por confirmar')
    default: return name
  }
}

export function nonMmaHint(language: string | boolean = false, discipline?: string | null) {
  if (['Amateur MMA', 'Exhibition', 'Unconfirmed', 'Underground', 'Boxing'].includes(discipline?.trim() ?? '')) {
    return L(language, 'Fora do cartel de MMA profissional.', 'Excluded from the professional MMA record.', 'Hors bilan professionnel de MMA.', 'No cuenta en el récord de MMA profesional.')
  }
  return L(language, 'Esta luta não é de MMA, mas conta no cartel.', 'Not an MMA bout, but it counts in the record.', "Ce combat n’est pas du MMA, mais il compte dans le palmarès.", 'Esta pelea no es de MMA, pero cuenta en el récord.')
}

/** "KO/TKO · R2 · 4:07" for a fought bout, null for one that has not happened. */
export function fightSummary(fight: Pick<OrgFightResult, 'method' | 'method_detail' | 'round' | 'time'>, language: string | boolean = false) {
  const parts = [formatMethod(fight.method, fight.method_detail, language), fight.round ? `R${fight.round}` : null, fight.time]
  const text = parts.filter(Boolean).join(' · ')
  return text || null
}

export function formatDate(date: string | null, withYear = true, language: string | boolean = false) {
  if (!date) return L(language, 'Data a definir', 'Date unknown', 'Date à confirmer', 'Fecha por definir')
  const parsed = new Date(`${date}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return date
  return preferredDate(localeTag(language), {year:withYear?'numeric':undefined,month:'short',day:'numeric'}).format(parsed)
}

/** True when most of the file has no age or height (ONE, whose profiles were never collected): the pages then must not promise them. */
export function mostlyUnmeasured(fighters: Pick<OrgFighter, 'age' | 'height_cm'>[]) {
  return fighters.length > 0 && fighters.filter((fighter) => fighter.age != null && fighter.height_cm != null).length * 2 < fighters.length
}

export function formatRecord(fighter: Pick<OrgFighter, 'wins' | 'losses' | 'draws' | 'no_contests'>) {
  if (fighter.wins == null || fighter.losses == null) return null
  const base = `${fighter.wins}-${fighter.losses}-${fighter.draws ?? 0}`
  return fighter.no_contests ? `${base} (${fighter.no_contests} NC)` : base
}

/** 167.6 cm -> 5'6" (168 cm) or 168 cm (5'6") in PT */
export function formatHeight(cm: number | null, language: string | boolean = false) {
  if (cm == null) return null
  const inches = Math.round(cm / 2.54)
  const imperial = `${Math.floor(inches / 12)}'${inches % 12}"`
  const metric = `${Math.round(cm)} cm`
  return uiLang(language) === 'en' ? `${imperial} (${metric})` : `${metric} (${imperial})`
}

/** 175.3 cm -> 69" (175 cm) or 175 cm (69") in PT */
export function formatReach(cm: number | null, language: string | boolean = false) {
  if (cm == null) return null
  const imperial = `${Math.round(cm / 2.54)}"`
  const metric = `${Math.round(cm)} cm`
  return uiLang(language) === 'en' ? `${imperial} (${metric})` : `${metric} (${imperial})`
}

export function formatWeight(lbs: number | null, language: string | boolean = false) {
  if (lbs == null) return null
  const kilos = Math.round(lbs * 0.45359237)
  const imperial = `${Math.round(lbs)} lbs`
  const metric = `${kilos} kg`
  return uiLang(language) === 'en' ? `${imperial} (${metric})` : `${metric} (${imperial})`
}

/** Lightest to heaviest, men's divisions first, then women's. */
const DIVISION_ORDER = [
  'Flyweight', 'Bantamweight', 'Featherweight', 'Lightweight', 'Welterweight', 'Middleweight', 'Super Middleweight',
  'Light Heavyweight', 'Cruiserweight', 'Heavyweight', "Women's Atomweight", "Women's Strawweight", "Women's Flyweight",
  "Women's Bantamweight", "Women's Featherweight", "Women's Lightweight",
]

export function compareDivisions(a: string, b: string) {
  const rank = (division: string) => {
    const index = DIVISION_ORDER.indexOf(division)
    return index === -1 ? DIVISION_ORDER.length : index
  }
  return rank(a) - rank(b) || a.localeCompare(b)
}

/** Where the fighter lives and trains, without repeating the same place twice. */
export function originLine(fighter: Pick<OrgFighter, 'hometown' | 'fighting_out_of' | 'country'>, language: string | boolean = false) {
  const places = [fighter.hometown, fighter.fighting_out_of].filter((place, index, all): place is string => Boolean(place) && all.indexOf(place) === index)
  return places.length ? places.map((place) => translateHometown(place, language)).join(' · ') : (fighter.country ? localizeCountryName(fighter.country, language) : null)
}
