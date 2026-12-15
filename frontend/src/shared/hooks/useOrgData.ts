import { useEffect, useState } from 'react'

import {
  getOrgDataInfo,
  getOrgEvents,
  getOrgFighterFights,
  getOrgFighters,
  getOrgRankings,
  getOrgUpcomingEvents,
} from '../services/api'
import type { DataInfo, FightRecord, OrgEvent, OrgFighter, OrgRankingCategory } from '../types/api'
import i18n from '../../i18n'
import { L } from '../../i18n/lang'

/**
 * Data of the organizations other than the UFC. Every answer is requested once per organization and shared by all the
 * components that ask for it (the home page and the header search both need the fighter list).
 */
const requests = new Map<string, Promise<unknown>>()
const answers = new Map<string, unknown>()

function load<T>(key: string, loader: () => Promise<T>): Promise<T> {
  let request = requests.get(key) as Promise<T> | undefined
  if (!request) {
    request = loader().then(
      (data) => {
        answers.set(key, data)
        return data
      },
      (error) => {
        requests.delete(key) // let the next mount try again
        throw error
      },
    )
    requests.set(key, request)
  }
  return request
}

/** Forget everything (tests start every case from an empty cache). */
export function resetOrgData() {
  requests.clear()
  answers.clear()
}

export function useOrgResource<T>(key: string | null, loader: () => Promise<T>, errorMessage: string, empty: T) {
  const [state, setState] = useState<{ key: string | null; data: T; error: string | null }>(() => ({
    key,
    data: key && answers.has(key) ? (answers.get(key) as T) : empty,
    error: null,
  }))

  useEffect(() => {
    if (!key) return
    let active = true
    load(key, loader)
      .then((data) => active && setState({ key, data, error: null }))
      .catch((error) => {
        console.error(error)
        if (active) setState({ key, data: empty, error: errorMessage })
      })
    return () => {
      active = false
    }
    // The loader and the empty value are recreated on every render; the key says everything that matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // The state belongs to the key it was loaded for: a new key (another fighter, another organization) starts loading.
  const current = state.key === key
  const cached = key !== null && answers.has(key)
  const data = cached ? (answers.get(key as string) as T) : current ? state.data : empty
  const failed = current && state.error !== null
  return { data, loading: key !== null && !cached && !failed, error: failed ? state.error : null }
}

const NO_FIGHTERS: OrgFighter[] = []
const NO_EVENTS: OrgEvent[] = []
const NO_RANKINGS: OrgRankingCategory[] = []
const NO_FIGHTS: FightRecord[] = []

/** Pass null to skip the request (the header search runs on every page, including the UFC ones). */
export function useOrgFighters(org: string | null) {
  const { data, loading, error } = useOrgResource(
    org && `${org}:fighters`,
    () => getOrgFighters(org as string),
    L(i18n.language, 'Não foi possível carregar os lutadores da API.', 'Unable to load fighters from the API.', 'Impossible de charger les combattants depuis l’API.', 'No se pudieron cargar los peleadores desde la API.'),
    NO_FIGHTERS,
  )
  return { fighters: data, loading, error }
}

export function useEventDay() {
  const [day, setDay] = useState(() => new Date().toISOString().slice(0, 10))
  useEffect(() => {
    const midnight = Date.parse(day + 'T00:00:00Z') + 86400000
    const timer = window.setTimeout(() => setDay(new Date().toISOString().slice(0, 10)), midnight - Date.now())
    return () => window.clearTimeout(timer)
  }, [day])
  return day
}

export function useOrgEvents(org: string) {
  const day = useEventDay()
  const { data, loading, error } = useOrgResource(
    `${org}:events:${day}`,
    () => getOrgEvents(org),
    L(i18n.language, 'Não foi possível carregar os eventos da API.', 'Unable to load events from the API.', 'Impossible de charger les événements depuis l’API.', 'No se pudieron cargar los eventos desde la API.'),
    NO_EVENTS,
  )
  return { events: data, loading, error }
}

/** Pass null to skip the request (the landing asks the UFC's own endpoint instead). */
export function useOrgUpcomingEvents(org: string | null) {
  const day = useEventDay()
  const { data, loading, error } = useOrgResource(
    org && `${org}:upcoming:${day}`,
    () => getOrgUpcomingEvents(org as string),
    L(i18n.language, 'Não foi possível carregar os próximos eventos da API.', 'Unable to load upcoming events from the API.', 'Impossible de charger les prochains événements depuis l’API.', 'No se pudieron cargar los próximos eventos desde la API.'),
    NO_EVENTS,
  )
  return { events: data, loading, error }
}

export function useOrgRankings(org: string) {
  const { data, loading, error } = useOrgResource(
    `${org}:rankings`,
    () => getOrgRankings(org),
    L(i18n.language, 'Não foi possível carregar o ranking da API.', 'Unable to load rankings from the API.', 'Impossible de charger les classements depuis l’API.', 'No se pudo cargar el ranking desde la API.'),
    NO_RANKINGS,
  )
  return { rankings: data, loading, error }
}

export function useOrgDataInfo(org: string) {
  const { data, loading, error } = useOrgResource<DataInfo | null>(
    `${org}:data-info`,
    () => getOrgDataInfo(org),
    L(i18n.language, 'Não foi possível carregar a data da última atualização.', 'Unable to load the last update date.', 'Impossible de charger la date de la dernière mise à jour.', 'No se pudo cargar la fecha de la última actualización.'),
    null,
  )
  return { dataInfo: data, loading, error }
}

export function useOrgFighterFights(org: string, fighter: string) {
  const { data, loading, error } = useOrgResource(
    `${org}:fights:${fighter}`,
    () => getOrgFighterFights(org, fighter),
    L(i18n.language, 'Não foi possível carregar as lutas deste atleta.', 'Unable to load this fighter’s fights.', 'Impossible de charger les combats de ce combattant.', 'No se pudieron cargar las peleas de este peleador.'),
    NO_FIGHTS,
  )
  return { fights: data, loading, error }
}
