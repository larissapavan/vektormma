import { isPublishedComplete, publishedEvent, recentPublishedResults, removePublishedUpcoming, withPublishedBmf, withPublishedFighterResults } from '../data/publishedResults'
import { agendaDayInZone, brasiliaTimeZone } from '../data/agenda'
import { scheduleDay, scheduleTimeZone } from '../data/eventTime'
import axios from 'axios'

import { apiBaseURL, BUILD_ID } from './apiBase'
import { eventsFrom, rowsFrom, type Columns, type EventColumns } from './columns'
import type {
  DivisionMatrix,
  MmaAgendaEvent,
  MmaFavoriteAlert,
  MmaLibraryItem,
  MmaResearchRequest,
  MmaResearchResult,
  CardFollowStatus,
  FollowedCard,
  OtherOrganization,
  ChampionsResponse,
  DataInfo,
  FighterModelRecord,
  Surprises,
  EventPage,
  EventSummary,
  FighterPerformance,
  FighterProfile,
  FighterPickerEntry,
  HeadToHeadResponse,
  FightRecord,
  GymDetail,
  GymSummary,
  HealthInfo,
  UpcomingPick,
  RecentResults,
  TrackRecord,
  NewsResponse,
  OpponentsResponse,
  RecordBookResponse,
  CancelledFightsResponse,
  MatchmakingRequest,
  MatchmakingResponse,
  ModelInfo,
  OrgEvent,
  OrgFighter,
  OrgRankingCategory,
  PredictionResponse,
  RankingCategory,
} from '../types/api'

// Every request carries the build id, so each deploy starts with fresh answers instead of whatever the browser cached
// from the previous one (the API caches for up to an hour).
const api = axios.create({
  baseURL: apiBaseURL,
  timeout: 60000,
  params: { v: BUILD_ID },
})

// Several parts of one page ask for the same thing at the same moment: the header, the page and a card each want the
// health check, the model figures or the picks. One request serves them all. Nothing is kept afterwards: once the
// request settles, the next call asks the server (or the browser cache) again.
const inFlight = new Map<string, Promise<unknown>>()

function shared<T>(key: string, request: () => Promise<T>): Promise<T> {
  const running = inFlight.get(key)
  if (running) return running as Promise<T>
  const promise = request().finally(() => inFlight.delete(key))
  inFlight.set(key, promise)
  return promise
}

/** Asks for a long list as columns (see columns.ts). */
const COLUMNS = { columns: true }

export const getFighters = async () => {
  const response = await api.get<FighterProfile[] | Columns>('/fighters', { params: { ufc_only: true, ...COLUMNS } })
  return rowsFrom<FighterProfile>(response.data).map((profile) => withPublishedBmf(removePublishedUpcoming(profile)))
}

export const getFighterPicker = () =>
  shared('/fighters?picker=true', async () => {
    const response = await api.get<FighterPickerEntry[] | Columns>('/fighters', {
      params: { ufc_only: true, picker: true, ...COLUMNS },
    })
    return rowsFrom(response.data)
  })

export const getFighterProfile = (name: string) => {
  const path = `/fighters/${encodeURIComponent(name)}`
  return shared(path, async () => withPublishedBmf(removePublishedUpcoming((await api.get<FighterProfile>(path)).data)))
}

export const getPhotoCredits = () =>
  shared('/photo-credits', async () => {
    const response = await api.get<{ credits: Record<string, string[]> }>('/photo-credits')
    return response.data
  })

export const getEvents = async () => {
  const response = await api.get<EventSummary[] | EventColumns>('/events', { params: COLUMNS })
  return eventsFrom(response.data)
}

export const getUpcomingEvents = async () => {
  const response = await api.get<EventSummary[]>('/events/upcoming')
  return response.data.filter((event) => !isPublishedComplete(event))
}

/** One UFC event; null when the address names none. */
export const getEventPage = async (slug: string, fresh = false): Promise<EventPage | null> => {
  const published = publishedEvent(slug)
  try {
    const response = await api.get<EventPage>(`/events/${encodeURIComponent(slug)}`, fresh ? { params: { refresh: Date.now() } } : undefined)
    return published && (!response.data || published.decided > response.data.decided) ? published : response.data
  } catch (error) {
    if (published) return published
    if ((error as { response?: { status?: number } })?.response?.status === 404) return null
    throw error
  }
}

export const getRankings = async () => {
  const response = await api.get<RankingCategory[]>('/rankings')
  return response.data
}

export const getDivisionMatrix = async (category: string, top = 8) => {
  const response = await api.get<DivisionMatrix>('/predict/division', { params: { category, top } })
  return response.data
}

export const getUpcomingPicks = () =>
  shared('/predict/upcoming', async () => {
    const response = await api.get<UpcomingPick[]>('/predict/upcoming')
    return response.data.filter((pick) => !isPublishedComplete({ name: pick.event_name, date: pick.event_date }))
  })

export const getRecentResults = async (days: number, includePublished = false) => {
  try {
    const response = await api.get<RecentResults>('/results/recent', { params: { days } })
    return includePublished ? recentPublishedResults(days, response.data) ?? response.data : response.data
  } catch (error) {
    const published = includePublished ? recentPublishedResults(days) : undefined
    if (published) return published
    throw error
  }
}

export const getTrackRecord = async () => {
  const response = await api.get<TrackRecord>('/track-record')
  return response.data
}

export const getNews = async (limit = 6) => {
  const response = await api.get<NewsResponse>('/news', { params: { limit } })
  return response.data
}

export const getRecordBook = async () => {
  const response = await api.get<RecordBookResponse>('/record-book')
  return response.data
}

export const getCancelledFights = async () => {
  const response = await api.get<CancelledFightsResponse>('/cancelled-fights')
  return response.data
}

export const getMatchmaking = async (request: MatchmakingRequest) => {
  const response = await api.post<MatchmakingResponse>('/game/matchmaking', request)
  return response.data
}

export const getChampions = async () => {
  const response = await api.get<ChampionsResponse>('/champions')
  return response.data
}

export const getOpponents = async (fighter: string) => {
  const response = await api.get<OpponentsResponse>(`/fighters/${encodeURIComponent(fighter)}/opponents`)
  return response.data.opponents
}

export const getHeadToHead = async (fighterA: string, fighterB: string) => {
  const response = await api.get<HeadToHeadResponse>('/head-to-head', {
    params: { fighter_a: fighterA, fighter_b: fighterB },
  })
  return response.data
}

export const getFighterPerformance = async (fighterName: string) => {
  const response = await api.get<FighterPerformance>(`/fighters/${encodeURIComponent(fighterName)}/performance`)
  return withPublishedFighterResults(response.data)
}

export const getOtherOrganizations = async (fighterName: string) => {
  const response = await api.get<OtherOrganization[]>(`/fighters/${encodeURIComponent(fighterName)}/other-organizations`)
  return response.data
}

export const getModelRecord = async (fighterName: string) => {
  const response = await api.get<FighterModelRecord>(`/fighters/${encodeURIComponent(fighterName)}/model-record`)
  return response.data
}

export const getSurprises = async () => {
  const response = await api.get<Surprises>('/track-record/surprises')
  return response.data
}

export const getModelInfo = () =>
  shared('/model-info', async () => {
    const response = await api.get<ModelInfo>('/model-info')
    return response.data
  })

export const getHealth = () =>
  shared('/health', async () => {
    const response = await api.get<HealthInfo>('/health', { timeout: 20000 })
    return response.data
  })

/** Keep pinging for a while so a brief restart of the server does not show up as an outage. */
export const waitForHealth = async (attempts = 8) => {
  let lastError: unknown
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await getHealth()
    } catch (requestError) {
      lastError = requestError
      await new Promise((resolve) => setTimeout(resolve, Math.min(3000 * (attempt + 1), 10000)))
    }
  }
  throw lastError
}

export const getDataInfo = () =>
  shared('/data-info', async () => {
    const response = await api.get<DataInfo>('/data-info')
    return response.data
  })

const MEMBERSHIP_TOKEN = 'vektor:membership-token'

export function setMembershipToken(token: string | null) {
  if (token) sessionStorage.setItem(MEMBERSHIP_TOKEN, token)
  else sessionStorage.removeItem(MEMBERSHIP_TOKEN)
}

function membershipAuthorization() {
  const token = sessionStorage.getItem(MEMBERSHIP_TOKEN)
  return token ? { Authorization: `Bearer ${token}` } : undefined
}

export interface MembershipAccount {
  email: string | null
  premium: boolean
  billing_portal: boolean
  accounts_available: boolean
  billing_available: boolean
}

export async function getFollowedCards() {
  const headers = membershipAuthorization()
  if (!headers) return { premium: false, cards: [] }
  const { data } = await api.get<{ premium: boolean; cards: FollowedCard[] }>('/membership/cards', { headers })
  return data
}

export async function getCardFollow(slug: string): Promise<CardFollowStatus> {
  const headers = membershipAuthorization()
  if (!headers) return { premium: false, review: null }
  try {
    const { data } = await api.get<CardFollowStatus>(`/membership/cards/${encodeURIComponent(slug)}`, { headers })
    return data
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      setMembershipToken(null)
      return { premium: false, review: null }
    }
    throw error
  }
}

export async function setCardFollow(slug: string, following: boolean): Promise<CardFollowStatus> {
  const { data } = await api.post<CardFollowStatus>(`/membership/cards/${encodeURIComponent(slug)}`, { following }, { headers: membershipAuthorization() })
  return data
}

export function hasMembershipSession() {
  return Boolean(membershipAuthorization())
}

export async function compareMmaHistory(payload: MmaResearchRequest) {
  return (await api.post<{ results: [MmaResearchResult, MmaResearchResult]; divisions: string[] }>('/mma/research', payload, {
    headers: membershipAuthorization(),
  })).data
}

export async function getMmaAgenda(params: Record<string, string | boolean | number>, signal?: AbortSignal) {
  const { data } = await api.get<{ events: MmaAgendaEvent[]; total: number }>('/mma/agenda', { params, signal })
  if (params.upcoming !== true) return data
  const timeZone = params.market === 'BR' ? brasiliaTimeZone : 'UTC'
  const today = agendaDayInZone(new Date(), timeZone)
  const events = data.events.filter((event) => {
    const chosen = typeof params.time_zone === 'string' ? scheduleTimeZone(params.time_zone, event.venue_time_zone) : null
    const day = chosen ? scheduleDay(event.date, event.starts_at, chosen)
      : params.market === 'BR' ? scheduleDay(event.date, event.starts_at, timeZone) : event.date
    return (!day || day >= (chosen ? agendaDayInZone(new Date(), chosen) : today)) && (event.org !== 'ufc' || !isPublishedComplete({ ...event, slug: event.id }))
  })
  const atEnd = Number(params.offset ?? 0) + data.events.length >= data.total
  return { events, total: atEnd ? data.total - (data.events.length - events.length) : data.total }
}

export async function getMmaNationalities(signal?: AbortSignal) {
  return (await api.get<string[]>('/mma/nationalities', { signal })).data
}

export async function searchMmaLibrary(params: Record<string, string>, signal?: AbortSignal) {
  return (await api.get<{ items: MmaLibraryItem[] }>('/mma/search', { params, signal })).data.items
}

export async function getMmaFavorites() {
  return (await api.get<{ items: MmaLibraryItem[] }>('/mma/favorites', { headers: membershipAuthorization() })).data.items
}

export async function getSignedInMmaFavorites() {
  return membershipAuthorization() ? getMmaFavorites() : []
}

export async function getMmaFavoriteAlerts() {
  return (await api.get<{ alerts: MmaFavoriteAlert[] }>('/mma/favorite-alerts', { headers: membershipAuthorization() })).data.alerts
}

export async function acknowledgeMmaFavoriteAlerts() {
  await api.post('/mma/favorite-alerts/acknowledge', null, { headers: membershipAuthorization() })
}

export async function saveMmaFavorite(item: MmaLibraryItem, saved: boolean) {
  await api.post('/mma/favorites', { id: item.id, org: item.org, kind: item.kind, saved }, { headers: membershipAuthorization() })
}

export async function downloadMmaAgenda(params: Record<string, string | boolean | number>) {
  const { data } = await api.get<Blob>('/mma/export', { params, headers: membershipAuthorization(), responseType: 'blob' })
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = 'vektor-mma-events.csv'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function getMembershipAccount() {
  const headers = membershipAuthorization()
  try {
    return (await api.get<MembershipAccount>('/membership/account', { headers })).data
  } catch (error) {
    if (!headers || !axios.isAxiosError(error) || ![401, 403].includes(error.response?.status ?? 0)) throw error
    setMembershipToken(null)
    return (await api.get<MembershipAccount>('/membership/account')).data
  }
}

export async function submitMembershipCredentials(mode: 'sign-in' | 'sign-up', email: string, password: string) {
  const { data } = await api.post<{ access_token?: string }>(`/membership/${mode}`, { email, password })
  if (data.access_token) setMembershipToken(data.access_token)
}

export async function openMembershipBilling(action: 'checkout' | 'portal') {
  const { data } = await api.post<{ url: string }>(`/membership/${action}`, null, { headers: membershipAuthorization() })
  window.location.assign(data.url)
}

export const predictFight = async (fighter_a_name: string, fighter_b_name: string, scheduledRounds?: 3 | 5) => {
  const payload = {
    fighter_a: fighter_a_name,
    fighter_b: fighter_b_name,
    ...(scheduledRounds == null ? {} : { scheduled_rounds: scheduledRounds }),
  }
  const headers = membershipAuthorization()
  try {
    return (await api.post<PredictionResponse>('/predict', payload, { headers })).data
  } catch (error) {
    if (scheduledRounds != null || !headers || !axios.isAxiosError(error) ||
      ![401, 403, 502, 503].includes(error.response?.status ?? 0)) throw error
    if ([401, 403].includes(error.response?.status ?? 0)) setMembershipToken(null)
    return (await api.post<PredictionResponse>('/predict', payload)).data
  }
}

// Organizations other than the UFC share one set of endpoints, /orgs/{id}/...

export const getOrgFighters = async (org: string) => {
  const response = await api.get<OrgFighter[] | Columns>(`/orgs/${org}/fighters`, { params: COLUMNS })
  return rowsFrom(response.data)
}

export const getOrgEvents = async (org: string) => {
  const response = await api.get<OrgEvent[] | EventColumns>(`/orgs/${org}/events`, { params: COLUMNS })
  return eventsFrom(response.data)
}

export const getOrgUpcomingEvents = async (org: string) => {
  const response = await api.get<OrgEvent[]>(`/orgs/${org}/events/upcoming`)
  return response.data
}

export const getOrgRankings = async (org: string) => {
  const response = await api.get<OrgRankingCategory[]>(`/orgs/${org}/rankings`)
  return response.data
}

export const getOrgFighterFights = async (org: string, fighter: string) => {
  const response = await api.get<FightRecord[]>(`/orgs/${org}/fighters/${encodeURIComponent(fighter)}/fights`)
  return response.data
}

export const getOrgDataInfo = (org: string) =>
  shared(`/orgs/${org}/data-info`, async () => {
    const response = await api.get<DataInfo>(`/orgs/${org}/data-info`)
    return response.data
  })

export const getOrgUpcomingPicks = (org: string) =>
  shared(`/orgs/${encodeURIComponent(org)}/predict/upcoming`, async () => {
    const response = await api.get<UpcomingPick[]>(`/orgs/${encodeURIComponent(org)}/predict/upcoming`)
    return response.data
  })

// Gyms are shared by every organization: a gym is matched with the fighters of each one.

export const getGyms = async () => {
  const response = await api.get<GymSummary[]>('/gyms')
  return response.data
}

export const getGym = async (slug: string) => {
  const response = await api.get<GymDetail>(`/gyms/${encodeURIComponent(slug)}`)
  return response.data
}

export type RankedResult = {player:string; day:string; correct:boolean; model:boolean|null; own?:boolean}
export type LeagueChoice = {a:string; b:string; winner:string; day:string}
export const leagueBoard = async () => (await api.get<{enabled:boolean;rows:RankedResult[];mine:LeagueChoice[]}>('/membership/league',{headers:membershipAuthorization()})).data
export const submitChoice = (choice:LeagueChoice,slug:string) => api.post('/membership/league',{...choice,slug},{headers:membershipAuthorization()})
export const forecastArchive = async () => (await api.get<(import('../types/api').TrackedFight & {division:string|null})[]>('/track-record/history')).data
