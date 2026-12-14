import { useEffect, useState } from 'react'
import { normalizeFighterName } from '../hooks/useFighterImages'
import type { FightRecord } from '../types/api'
import { ORGS, type OrgId } from './orgs'

export type Person = {
  names: Partial<Record<OrgId, string>>
  nick?: string[]
  spellings?: string[]
  height_cm?: number
  weight_lbs?: number
  reach_cm?: number
  leaders?: [string, string, string][]
  hof?: boolean
  photo: string | null
  records?: { wins: number; losses: number; draws: number; nc: number; source: OrgId; checked: string }[]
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
  return entries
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
        if (normalizeFighterName(f.opponent) !== normalizeFighterName(r.opponent)) return false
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
export function professional(person: Person, bouts: Bout[]) {
  const tracked = summary(bouts)
  const sources = person.records?.filter(
    (r) => r.wins >= tracked.wins && r.losses >= tracked.losses && r.draws >= tracked.draws && r.nc >= tracked.nc,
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
