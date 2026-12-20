import { expandFollows, findPerson, useDirectory, watchKeys } from './unified'
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { OrgId } from './orgs'

export type Entry = [string, OrgId, string, string, string]
type Updates = {
  timeline?: [string,string,string,string,string,string,string,string][]
  changes?: Entry[]
  review?: Record<string,{failed:boolean;pending:number}>
  seen: Record<string, string>
  latest: Record<string, [string, string]>
  reigns?: Record<string,string>
  titles?: [string,string,string,string,string][]
  sources?: Record<string,string>
  feed: Entry[]
  info: Record<string, string>
  history: Record<string, [string, string][]>
}
let request: Promise<Updates> | undefined
export function useUpdates(enabled = true, refreshOnMount = false) {
  const [state, set] = useState<Updates | null | undefined>()
  useEffect(() => {
    if (!enabled) return
    let live = true
    if (!request || refreshOnMount) {
      request = fetch('/mma-updates.json', { cache: refreshOnMount ? 'no-cache' : 'default' }).then(async (response) => {
        const data = await response.json()
        if (!response.ok || !Array.isArray(data?.feed) || !data.history || !data.info) throw Error()
        return data
      })
    }
    const pending = request
    pending
      .then((data) => {
        if (live) set(data)
      })
      .catch(() => {
        if (request === pending) request = undefined
        if (live) set(null)
      })
    return () => {
      live = false
    }
  }, [enabled, refreshOnMount])
  return state
}

const key = 'vektor:following:v1'
function subscribe(fn: () => void) {
  window.addEventListener('storage', fn)
  window.addEventListener(key, fn)
  return () => {
    window.removeEventListener(key, fn)
    window.removeEventListener('storage', fn)
  }
}
function read() {
  try {
    return localStorage.getItem(key) || '{}'
  } catch {
    return '{}'
  }
}
export function useWatch() {
  const raw = useSyncExternalStore(subscribe, read, () => '{}')
  let saved: Record<string, string> = {}
  try {
    const value = JSON.parse(raw)
    if (value && typeof value === 'object' && !Array.isArray(value)) saved = value
  } catch {
    /* unreadable preference */
  }
  const directory = useDirectory(Object.keys(saved).some((id) => id.includes('|')))
  const matched = expandFollows(saved, directory)
  function toggle(id: string) {
    const next = { ...saved }
    const [org, name] = id.split('|')
    const match = name && findPerson(directory, org, name)
    if (matched[id]) {
      for (const alias of match ? watchKeys(match[1]) : [id]) delete next[alias]
    } else next[id] = new Date().toISOString()
    localStorage.setItem(key, JSON.stringify(next))
    window.dispatchEvent(new Event(key))
  }
  return { saved, matched, toggle }
}

export function follows(saved: Record<string, string>, org: string, names: string[] = []) {
  return Boolean(saved[org] || names.some((name) => saved[org + '|' + name]))
}

export function unread(
  feed: Entry[],
  seen: Record<string, string>,
  saved: Record<string, string>,
  readAt: string,
) {
  return feed.filter(([date, org, type, name]) => {
    if (!['bout', 'cancelled', 'ranking', 'replacement'].includes(type)) return false
    const names = name.split(/ × | → /).sort()
    const added = seen[type === 'bout' ? [org, date, ...names].join('|') : [org, type, date, name].join('|')]
    return added > readAt && [org, ...names.map((n) => org + '|' + n)].some((id) => saved[id] && added > saved[id])
  })
}

export function watchedChanges(timeline: string[][], saved: Record<string,string>, since: string) {
  return timeline.filter(([at,org,,,kind,pair,prior]) => {
    if (at <= since || !['weight','time','segment','order','replacement'].includes(kind)) return false
    const names = pair.split(' × ')
    if (kind === 'replacement' && prior) names.push(...prior.split(' × '))
    return [org,...names.map((n)=>org+'|'+n)].some((id)=>saved[id] && at>saved[id])
  })
}
