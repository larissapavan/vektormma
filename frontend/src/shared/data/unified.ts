import { reviewedRecord, reviewedOn } from './reviewedRecords'
import { nearWord } from './searchHistory'
import { useEffect, useState } from 'react'
import { normalizeFighterName } from '../hooks/useFighterImages'
import type { FightRecord } from '../types/api'
import { ORGS, type OrgId } from './orgs'

export type Person = {
  names: Partial<Record<OrgId, string>>
  redirects?: Record<string, [OrgId, string][]>
  nick?: string[]
  spellings?: string[]
  height_cm?: number
  weight_lbs?: number
  reach_cm?: number
  leaders?: [string, string, string][]
  hof?: boolean
  photo: string | null
  records?: { wins: number; losses: number; draws: number; nc: number; source: OrgId | 'sherdog'; url?: string; checked: string }[]
  aliases?: [OrgId, string][]
  reigns?: [string, string, number, string][]
}
export type Directory = Record<string, Person>
let pending: Promise<Directory> | undefined
export function useDirectory(enabled = true) {
  const [directory, set] = useState<Directory | null | undefined>()
  useEffect(() => {
    if (!enabled) return
    let live = true
    pending ??= fetch('/profiles.json').then(async (response) => {
      if (!response.ok) throw Error()
      const result = await response.json()
      if (!result || !Object.values(result as Directory).every((row) => row?.names)) throw Error()
      return result
    })
    pending
      .then((d) => {
        if (live) set(d)
      })
      .catch(() => {
        pending = undefined
        if (live) set(null)
      })
    return () => {
      live = false
    }
  }, [enabled])
  return directory
}
const indexes = new WeakMap<Directory, Map<string, [string, Person]>>()
export function findPerson(directory: Directory | null | undefined, org: string, name: string) {
  if (!directory) return
  let index = indexes.get(directory)
  if (!index) {
    index = new Map()
    for (const [slug, person] of Object.entries(directory))
      for (const id of watchKeys(person)) index.set(id, [slug, person])
    indexes.set(directory, index)
  }
  return index.get(org + '|' + name)
}

const searches = new WeakMap<Directory, [string, string][]>()
export function searchPeople(directory: Directory | null | undefined, query: string, org?: string) {
  const term = normalizeFighterName(query)
  if (!directory || !term) return []
  let entries = searches.get(directory)
  if (!entries) {
    entries = Object.entries(directory).map(([slug, p]) => [
      slug,
      normalizeFighterName(
        [
          ...Object.values(p.names),
          ...(p.aliases?.map((a) => a[1]) ?? []),
          ...(p.nick ?? []),
          ...(p.spellings ?? []),
        ].join(' '),
      ),
    ])
    searches.set(directory, entries)
  }
  const tokens = term.split(' ')
  const exact = entries
    .filter(
      ([slug, text]) => (!org || directory[slug].names[org as OrgId]) && tokens.every((t) => text.includes(t)),
    )
    .sort(
      (a, b) =>
        Number(b[1].startsWith(term)) - Number(a[1].startsWith(term)) ||
        Number(b[1].includes(term)) - Number(a[1].includes(term)) ||
        a[1].indexOf(term) - b[1].indexOf(term),
    )
    .slice(0, 8)
    .map(([slug]) => slug)
  if (exact.length || term.length < 4 || tokens.length > 6) return exact
  const similar: string[] = []
  for (const [slug, text] of entries) {
    if (org && !directory[slug].names[org as OrgId]) continue
    if (tokens.every((t) => text.includes(t) || text.split(' ').some((word) => nearWord(t, word))))
      similar.push(slug)
    if (similar.length === 8) break
  }
  return similar
}
export function profileSlug(directory: Directory, slug: string) {
  if (Object.hasOwn(directory, slug)) return slug
  return Object.keys(directory).find((k) => Object.hasOwn(directory[k].redirects ?? {}, slug))
}
export type Bout = FightRecord & { promotion: string }
export function promotion(org: string, f: FightRecord) {
  if (org !== 'ufc') return ORGS[org as OrgId].shortName
  if (f.is_ufc !== false && (!f.organization || f.is_ufc)) return 'UFC'
  const label = f.organization?.trim() || '—'
  if (/^professional fighters league/i.test(label)) return 'PFL'
  return (
    Object.values(ORGS).find(
      (o) =>
        label.toLowerCase() === o.shortName.toLowerCase() ||
        label.toLowerCase().startsWith(o.shortName.toLowerCase() + ' '),
    )?.shortName ?? label
  )
}
// These spellings describe the same bout only on the listed cards.
// Never use them to merge athletes in the directory.
const boutAliases = new Map([
  ['2024-01-27:chris daniel', 'christopher daniel'],
  ['2022-09-10:jingliang li', 'li jingliang'],
  ['2020-05-30:gabriel green', 'gabe green'],
  ['2023-05-13:ian garry', 'ian machado garry'],
  ['2025-10-04:vlastislav cepo', 'vlasto cepo'],
  ['2024-02-17:ian garry', 'ian machado garry'],
  ['2026-08-01:vlastislav cepo', 'vlasto cepo'],
  ['2020-02-22:xiaonan yan', 'yan xiaonan'],
  ['2026-08-08:jose luiz', 'jose montanha'],
  ['2025-07-19:ateba abega gautier', 'ateba gautier'],
  ['2021-05-01:konklak suphisara', 'loma lookboonmee'],
  ['2024-08-03:victoria dudakova', 'viktoriia dudakova'],
  ['2022-06-11:maheshate hayisaer', 'maheshate'],
  ['2024-07-20:seung woo choi', 'seungwoo choi'],
  ['2023-04-08:nuerdanbieke shayilan', 'shayilan nuerdanbieke'],
  ['2020-01-17:jose mariscal', 'chepe mariscal'],
  ['2025-04-12:patricio freire', 'patricio pitbull'],
  ['2016-06-17:thiago jambo goncalves', 'thiago goncalves'],
  ['2020-09-11:cristian torres', 'cristhian torres'],
  ['2022-02-26:zhu rong', 'rongzhu'],
  ['2024-03-16:ovince st preux', 'ovince saint preux'],
  ['2024-10-05:ovince st preux', 'ovince saint preux'],
  ['2025-12-13:marcus almeida', 'marcus buchecha'],
  ['2026-04-25:marcus almeida', 'marcus buchecha'],
  ['2019-05-11:antonio rogerio nogueira', 'rogerio nogueira'],
  ['2026-10-03:kalinn williams', 'khaos williams'],
  ['2020-07-24:solo hatley jr', 'chris hatley jr'],
  ['2021-06-11:matthew skibicki', 'matt skibicki'],
  ['2019-06-08:wilian lima', 'willian lima'],
  ['2019-09-14:joao rodrigues', 'joao paulo rodrigues de souza'],
  ['2023-04-21:sergei bilostenniy', 'sergey bilostenniy'],
  ['2024-08-02:sergei bilostenniy', 'sergey bilostenniy'],
  ['2013-10-10:fabricio guerreiro', 'fabricio silva'],
])
function opponentKey(f: FightRecord) {
  const name = normalizeFighterName(f.opponent)
  return boutAliases.get(f.date + ':' + name) ?? name
}

export function mergeBouts(groups: [string, FightRecord[]][]) {
  const rows: Bout[] = []
  // Prefer the promotion's own detail over a second copy in the athlete's career feed.
  for (const [org, fights] of groups) {
    for (const f of fights) {
      if (!f.date || (!f.method && !f.result && !f.outcome)) continue
      const next = {
        ...f,
        promotion: promotion(org, f),
        title_fight: Boolean(f.title_fight || f.bmf_title || f.interim_title),
      }
      const same = rows.find((r) => {
        if (normalizeFighterName(f.opponent) !== normalizeFighterName(r.opponent) &&
          (r.promotion !== next.promotion || r.result !== f.result || opponentKey(f) !== opponentKey(r))) return false
        if ((r.discipline || 'MMA').toUpperCase() !== (f.discipline || 'MMA').toUpperCase()) return false
        return (
          r.date === f.date ||
          (r.promotion === next.promotion &&
            Math.abs(Date.parse(r.date!) - Date.parse(f.date!)) === 86400000 &&
            r.result === f.result)
        )
      })
      if (!same) rows.push(next)
      else {
        const primary =
          (org === 'ufc' && f.is_ufc !== false) || (same.promotion === 'UFC' && next.promotion !== 'UFC')
            ? same
            : next
        Object.assign(same, {
          ...primary,
          title_fight: same.title_fight || next.title_fight,
          weight_class: primary.weight_class || same.weight_class || next.weight_class,
        })
      }
    }
  }
  return rows.sort((a, b) => b.date!.localeCompare(a.date!))
}
function editorialRecord(person: Person, bouts: Bout[]) {
  const record = reviewedRecord(person.names.ufc)
  if (!record || bouts.some(b => b.date && b.date > reviewedOn)) return
  if (person.records?.some(r => r.checked > reviewedOn)) return
  return { ...record, source: 'editorial' as const, checked: reviewedOn }
}
export function disputed(person: Person, bouts: Bout[] = []) {
  if (editorialRecord(person, bouts)) return false
  const totals = new Map<string, string>()
  return (
    person.records?.some((r) => {
      if (!r.checked) return false
      const value = [r.wins, r.losses, r.draws, r.nc].join('/')
      const previous = totals.get(r.checked)
      totals.set(r.checked, value)
      return previous !== undefined && previous !== value
    }) ?? false
  )
}
export function professional(person: Person, bouts: Bout[]) {
  const reviewed = editorialRecord(person, bouts)
  if (reviewed) return reviewed
  if (disputed(person, bouts)) return undefined
  const tracked = summary(bouts)
  const sources = person.records?.filter(
    (r) => !(r.source === 'sherdog' && bouts.some(b => b.date && b.date > r.checked && (!b.discipline || b.discipline.toUpperCase() === 'MMA'))) &&
      r.wins >= tracked.wins && r.losses >= tracked.losses && r.draws >= tracked.draws && r.nc >= tracked.nc,
  )
  const r = sources?.sort((a, b) => b.checked.localeCompare(a.checked))[0]
  if (r) return { ...r, total: r.wins + r.losses + r.draws + r.nc }
}
export function summary(bouts: Bout[]) {
  const mma = bouts.filter((f) => !f.discipline || f.discipline.toUpperCase() === 'MMA')
  const wins = mma.filter((f) => f.result === 'win').length
  const losses = mma.filter((f) => f.result === 'loss').length
  const draws = mma.filter((f) => !f.result && /draw/i.test(f.outcome || f.method || '')).length
  return { wins, losses, draws, nc: mma.length - wins - losses - draws, total: mma.length }
}

export function watchKeys(person: Person) {
  return [...Object.entries(person.names), ...(person.aliases ?? [])].map(([org, name]) => org + '|' + name)
}
export function expandFollows(saved: Record<string, string>, directory?: Directory | null) {
  const expanded = { ...saved }
  if (!directory) return expanded
  for (const id of Object.keys(saved)) {
    const [org, name] = id.split('|')
    if (!name) continue
    const match = findPerson(directory, org, name)
    if (!match) continue
    for (const alias of watchKeys(match[1])) {
      if (!expanded[alias] || expanded[alias] > saved[id]) expanded[alias] = saved[id]
    }
  }
  return expanded
}

export function rivalries(rows: Bout[]) {
  const groups = new Map<string, Bout[]>()
  for (const f of rows) {
    const n = f.opponent.trim()
    if (
      !n ||
      /^(tbd|unknown|tba|to be announced|–|—)$/i.test(n) ||
      (f.discipline && f.discipline.toUpperCase() !== 'MMA')
    )
      continue
    const bouts = groups.get(n) ?? []
    bouts.push(f)
    groups.set(n, bouts)
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length)
}
export function sharedOpponents(left: Bout[], right: Bout[]) {
  const others = new Map(rivalries(right))
  return rivalries(left).flatMap(([name, bouts]) => {
    const other = others.get(name)
    return other ? [{ name, left: summary(bouts), right: summary(other) }] : []
  })
}
