import { Performance } from './Performance'
import {Matchup} from './AnalysisPanels'
import {CareerPair} from './Competition'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeftRight, ArrowRight, CalendarDays, LoaderCircle, Share2, Swords, Trophy, Users } from 'lucide-react'

import { L, localeTag } from '../i18n/lang'
import { formatMethod as formatMethodLabel } from '../shared/data/orgFormat'
import { getDivisionName } from '../shared/data/divisions'
import { FighterProfileModal } from '../shared/components/FighterProfileModal'
import { FighterSelect } from '../shared/components/FighterSelect'
import { EditorialHeadToHeadSimulator } from '../shared/components/editorial/EditorialHeadToHeadSimulator'
import { useFighters } from '../shared/hooks/useFighters'
import { getHeadToHead, getOpponents, getUpcomingPicks } from '../shared/services/api'
import type { FightRecord, HeadToHeadResponse, Opponent, UpcomingPick } from '../shared/types/api'

function useOpponents(fighterName: string): Opponent[] {
  const [loaded, setLoaded] = useState<{ name: string; opponents: Opponent[] } | null>(null)

  useEffect(() => {
    if (!fighterName) return
    let cancelled = false
    getOpponents(fighterName)
      .then((opponents) => {
        if (!cancelled) setLoaded({ name: fighterName, opponents })
      })
      .catch((requestError) => console.error(requestError))
    return () => {
      cancelled = true
    }
  }, [fighterName])

  return loaded && loaded.name === fighterName ? loaded.opponents : []
}

export function HeadToHead() {
  const { t, i18n } = useTranslation()
  const { fighters, loading: loadingFighters } = useFighters()
  const [searchParams, setSearchParams] = useSearchParams()
  const presetA = searchParams.get('a') || searchParams.get('fighter_a') || ''
  const presetB = searchParams.get('b') || searchParams.get('fighter_b') || ''
  const [fighterAName, setFighterAName] = useState(() => presetA)
  const [fighterBName, setFighterBName] = useState(() => presetB)
  const [result, setResult] = useState<HeadToHeadResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [profileName, setProfileName] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'editorial' | 'classic'>('editorial')

  const chooseFighter = (side: 'a' | 'b', value: string) => {
    if (side === 'a') setFighterAName(value)
    else setFighterBName(value)
    const next = new URLSearchParams(searchParams)
    if (value) next.set(side, value)
    else next.delete(side)
    setSearchParams(next, { replace: true })
  }

  const swapCorners = () => {
    if (!fighterAName && !fighterBName) return
    const nextA = fighterBName
    const nextB = fighterAName
    setFighterAName(nextA)
    setFighterBName(nextB)
    const next = new URLSearchParams(searchParams)
    if (nextA) next.set('a', nextA)
    else next.delete('a')
    if (nextB) next.set('b', nextB)
    else next.delete('b')
    setSearchParams(next, { replace: true })
  }

  const opponentsOfA = useOpponents(fighterAName)
  const opponentsOfB = useOpponents(fighterBName)
  const suggestionsForB = useMemo(
    () => (fighterAName && opponentsOfA.length ? { label: fighterAName, opponents: opponentsOfA } : undefined),
    [fighterAName, opponentsOfA],
  )
  const suggestionsForA = useMemo(
    () => (fighterBName && opponentsOfB.length ? { label: fighterBName, opponents: opponentsOfB } : undefined),
    [fighterBName, opponentsOfB],
  )

  const canCompare = Boolean(fighterAName && fighterBName && fighterAName !== fighterBName)

  const handleCompare = async (a = fighterAName, b = fighterBName) => {
    if (!a || !b || a === b) {
      setError(t('predictor.selectTwoDifferent'))
      return
    }

    try {
      setLoading(true)
      setError(null)
      const data = await getHeadToHead(a, b)
      setResult(data)
    } catch (requestError) {
      console.error(requestError)
      setError(
        L(
          i18n.language,
          'Não foi possível carregar o histórico de confrontos. Verifique se o servidor está disponível.',
          'Unable to load head-to-head history. Check whether the backend is available.',
          'Impossible de charger l’historique des confrontations. Vérifiez si le serveur est disponible.',
          'No se pudo cargar el historial cara a cara. Verifica que el servidor esté disponible.',
        ),
      )
      setResult(null)
    } finally {
      setLoading(false)
    }
  }

  // The fights already on a card, offered as a shortcut while a corner is empty. The page itself opens empty unless the
  // address names the fighters.
  const [scheduled, setScheduled] = useState<UpcomingPick[]>([])
  useEffect(() => {
    let cancelled = false
    getUpcomingPicks()
      .then((picks) => {
        if (!cancelled) setScheduled(picks)
      })
      .catch(() => {
        // Without the list the page simply starts empty.
      })
    return () => {
      cancelled = true
    }
  }, [])

  // The pair's shared history follows the two corners.
  useEffect(() => {
    if (!fighterAName || !fighterBName || fighterAName === fighterBName) return
    void handleCompare(fighterAName, fighterBName)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fighterAName, fighterBName])

  const modeButton = (mode: 'editorial' | 'classic', label: string) => (
    <button
      type="button"
      aria-pressed={viewMode === mode}
      onClick={() => setViewMode(mode)}
      className={`min-h-11 flex-1 cursor-pointer px-5 text-[15px] font-bold sm:flex-none ${viewMode === mode ? 'bg-[var(--ink)] text-[var(--on-ink)]' : 'text-[var(--ink)] hover:bg-[var(--panel-hover)]'}`}
    >
      {label}
    </button>
  )

  return (
    <div className="space-y-7">
      <div className="brand-page-header flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-[40px] leading-none sm:text-[52px]">{L(i18n.language, 'Confronto direto', 'Head-to-head', 'Face-à-face', 'Cara a cara')}</h1>
          <p className="mt-2 max-w-[60ch] text-base sm:text-lg">
            {L(
              i18n.language,
              'Escolha dois lutadores para ver a chance de vitória estimada pelo modelo, os números lado a lado e o histórico entre eles.',
              'Choose two fighters to see the model’s estimated win chance, their numbers side by side and their history.',
              'Choisissez deux combattants pour voir la chance de victoire estimée par le modèle, leurs chiffres côte à côte et leur historique.',
              'Elige dos peleadores para ver la probabilidad de victoria estimada por el modelo, sus números lado a lado y su historial.',
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 max-sm:w-full">
          <div role="group" aria-label={L(i18n.language, 'Modo de confronto', 'Comparison view', 'Mode de comparaison', 'Modo de comparación')} className="flex overflow-hidden rounded-sm border-[1.5px] border-[var(--ink)] max-sm:w-full">
            {modeButton('editorial', L(i18n.language, 'Raio-X', 'Tale of the tape', 'Fiche comparative', 'Comparativa'))}
            {modeButton('classic', L(i18n.language, 'Histórico completo', 'Full history', 'Historique complet', 'Historial completo'))}
          </div>
          <button type="button" onClick={swapCorners} disabled={!fighterAName && !fighterBName} className="ghost-action inline-flex cursor-pointer items-center gap-2.5 px-[18px] disabled:cursor-not-allowed disabled:opacity-40">
            <ArrowLeftRight className="h-[18px] w-[18px]" aria-hidden="true" />
            {L(i18n.language, 'Inverter cantos', 'Swap corners', 'Inverser les coins', 'Intercambiar esquinas')}
          </button>
        </div>
      </div>

      <Performance initial={[fighterAName || "", fighterBName || ""].filter(Boolean)}/>
      {canCompare && (loadingFighters
        ? <div aria-hidden="true" className="h-[73px] border-y border-[var(--rule)]" />
        : <Matchup fighters={fighters} a={fighterAName} b={fighterBName} />)}
      {fighterAName && fighterBName && <CareerPair key={fighterAName+'|'+fighterBName} a={fighterAName} b={fighterBName}/>}
      {viewMode === 'editorial' ? (
        <EditorialHeadToHeadSimulator
          fighterA={fighterAName}
          fighterB={fighterBName}
          onSelectFighterA={(name) => chooseFighter('a', name)}
          onSelectFighterB={(name) => chooseFighter('b', name)}
          scheduled={scheduled}
          history={result}
        />
      ) : (
        <>
      <section>
        <h2 className="section-title">{t('headToHead.title')}</h2>
        <p className="mt-1.5 text-base text-[var(--muted)]">{t('headToHead.description')}</p>

        <div className="mt-4 grid gap-2.5 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-end">
          <FighterSelect
            label={t('headToHead.fighterA')}
            corner="red"
            value={fighterAName}
            fighters={fighters}
            disabledFighterName={fighterBName}
            placeholder={t('headToHead.selectFirst')}
            suggestions={suggestionsForA}
            onChange={(val) => chooseFighter('a', val)}
          />

          <div className="hidden justify-center pb-2.5 lg:flex">
            <button
              type="button"
              onClick={swapCorners}
              disabled={!fighterAName && !fighterBName}
              title={L(i18n.language, 'Inverter lutadores', 'Swap fighters', 'Inverser les combattants', 'Intercambiar peleadores')}
              aria-label={L(i18n.language, 'Inverter lutadores', 'Swap fighters', 'Inverser les combattants', 'Intercambiar peleadores')}
              className={`type-display group relative inline-flex items-center justify-center rounded-sm border border-[var(--rule)] bg-[var(--panel)] px-3 py-1.5 text-xl font-bold text-[var(--ink)] transition ${
                fighterAName || fighterBName ? 'cursor-pointer hover:bg-[var(--ink)] hover:text-white' : 'cursor-default'
              }`}
            >
              <span className={fighterAName || fighterBName ? 'group-hover:opacity-0 transition-opacity' : ''}>{t('common.vs')}</span>
              {fighterAName || fighterBName ? (
                <ArrowLeftRight className="absolute h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100" />
              ) : null}
            </button>
          </div>

          <FighterSelect
            label={t('headToHead.fighterB')}
            corner="blue"
            value={fighterBName}
            fighters={fighters}
            disabledFighterName={fighterAName}
            placeholder={t('headToHead.selectSecond')}
            suggestions={suggestionsForB}
            onChange={(val) => chooseFighter('b', val)}
          />
        </div>

        <button
          type="button"
          onClick={() => void handleCompare()}
          disabled={!canCompare || loading}
          className="primary-action mt-4 inline-flex items-center justify-center gap-2 px-6"
        >
          {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
          {loading ? t('headToHead.searching') : t('headToHead.findHistory')}
        </button>

        {error ? (
          <p role="alert" className="mt-3 error-note">
            {error}
          </p>
        ) : null}
      </section>

      {result ? <HeadToHeadResultView result={result} onOpenProfile={setProfileName} /> : null}
        </>
      )}

      {profileName ? (
        <FighterProfileModal
          key={profileName}
          name={profileName}
          onClose={() => setProfileName(null)}
          onSelectFighter={setProfileName}
        />
      ) : null}
    </div>
  )
}

function HeadToHeadResultView({ result, onOpenProfile }: { result: HeadToHeadResponse; onOpenProfile: (name: string) => void }) {
  const { t, i18n } = useTranslation()

  if (result.meetings.length === 0) {
    return (
      <div className="space-y-3">
        <section className="surface-card rounded-sm px-4 py-7 text-center">
          <p className="type-display text-2xl font-bold text-[var(--text-main)]">{t('headToHead.neverFought')}</p>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            {t('headToHead.neverFoughtDesc', { fighterA: result.fighter_a, fighterB: result.fighter_b })}
          </p>
        </section>

        {result.network_path.length > 0 ? <NetworkPathCard result={result} onOpenProfile={onOpenProfile} /> : null}
        {result.common_opponents.length > 0 ? <CommonOpponentsCard result={result} /> : null}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <section className="surface-card rounded-sm p-4 text-center">
        <p className="broadcast-label text-label text-[var(--text-muted)]">
          {L(i18n.language, `${result.meetings.length} ${result.meetings.length === 1 ? 'confronto' : 'confrontos'}`, `${result.meetings.length} ${result.meetings.length === 1 ? 'meeting' : 'meetings'}`, `${result.meetings.length} ${result.meetings.length === 1 ? 'affrontement' : 'affrontements'}`, `${result.meetings.length} ${result.meetings.length === 1 ? 'enfrentamiento' : 'enfrentamientos'}`)}
        </p>
        <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <button
            type="button"
            onClick={() => onOpenProfile(result.fighter_a)}
            className="type-display cursor-pointer truncate text-right text-lg font-bold text-[var(--text-main)] hover:text-[var(--ink)] hover:underline sm:text-xl"
          >
            {result.fighter_a}
          </button>
          <p className="data-value text-3xl font-bold text-[var(--ink)] sm:text-4xl">
            {result.fighter_a_wins}-{result.fighter_b_wins}
            {result.no_contests ? `-${result.no_contests}` : ''}
          </p>
          <button
            type="button"
            onClick={() => onOpenProfile(result.fighter_b)}
            className="type-display cursor-pointer truncate text-left text-lg font-bold text-[var(--text-main)] hover:text-[var(--ink)] hover:underline sm:text-xl"
          >
            {result.fighter_b}
          </button>
        </div>
      </section>

      <section className="grid gap-2.5">
        {result.meetings.map((meeting, index) => (
          <MeetingRow key={`${meeting.event_name}-${index}`} meeting={meeting} fighterA={result.fighter_a} fighterB={result.fighter_b} />
        ))}
      </section>

      {result.common_opponents.length > 0 ? <CommonOpponentsCard result={result} /> : null}
    </div>
  )
}

function NetworkPathCard({ result, onOpenProfile }: { result: HeadToHeadResponse; onOpenProfile: (name: string) => void }) {
  const { i18n } = useTranslation()
  const degrees = result.degrees_of_separation ?? 0

  return (
    <article className="surface-card rounded-sm p-3 sm:p-4">
      <div className="flex items-center gap-2 text-[var(--ink)]">
        <Share2 className="h-4 w-4" />
        <p className="broadcast-label text-label">
          {L(i18n.language, `Conexão pela rede de lutas • ${degrees} grau${degrees === 1 ? '' : 's'} de separação`, `Bout network path • ${degrees} degree${degrees === 1 ? '' : 's'} of separation`, `Réseau de combats • ${degrees} degré${degrees === 1 ? '' : 's'} de séparation`, `Ruta en la red de peleas • ${degrees} ${degrees === 1 ? 'grado' : 'grados'} de separación`)}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {result.network_path.map((name, index) => {
          const isEndpoint = index === 0 || index === result.network_path.length - 1
          return (
            <div key={`${name}-${index}`} className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenProfile(name)}
                className={`cursor-pointer rounded-sm border px-3 py-1.5 text-xs font-semibold transition hover:border-[var(--gold)] ${
                  isEndpoint ? 'border-[var(--rule)] bg-[var(--panel)] text-[var(--ink)]' : 'border-[var(--line-soft)] bg-[var(--surface-3)] text-[var(--text-main)]'
                }`}
              >
                {name}
              </button>
              {index < result.network_path.length - 1 ? <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#666666]" /> : null}
            </div>
          )
        })}
      </div>
    </article>
  )
}

function CommonOpponentsCard({ result }: { result: HeadToHeadResponse }) {
  const { i18n } = useTranslation()
  return (
    <article className="surface-card rounded-sm p-3 sm:p-4">
      <div className="flex items-center gap-2 text-[var(--ink)]">
        <Users className="h-4 w-4" />
        <p className="broadcast-label text-label">{L(i18n.language, `Adversários em comum (${result.common_opponents.length})`, `Common opponents (${result.common_opponents.length})`, `Adversaires communs (${result.common_opponents.length})`, `Rivales en común (${result.common_opponents.length})`)}</p>
      </div>
      <div className="mt-2.5 grid grid-cols-[1fr_auto_auto] items-center gap-x-2.5 gap-y-1.5">
        <span />
        <span className="type-tech text-right text-label font-semibold text-[var(--ink)]">{lastWord(result.fighter_a)}</span>
        <span className="type-tech text-right text-label font-semibold text-[var(--blue-text)]">{lastWord(result.fighter_b)}</span>
        {result.common_opponents.map((common) => (
          <Fragment key={common.opponent}>
            <span className="min-w-0 truncate rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-sm font-semibold text-[var(--text-main)]">
              {common.opponent}
            </span>
            <ResultChip result={common.fighter_a_result} />
            <ResultChip result={common.fighter_b_result} />
          </Fragment>
        ))}
      </div>
    </article>
  )
}

function ResultChip({ result }: { result: 'win' | 'loss' | null }) {
  const { i18n } = useTranslation()

  if (result === 'win') {
    return (
      <span className="type-tech justify-self-end rounded-sm border border-[var(--rule)] bg-[var(--panel)] px-2 py-0.5 text-label font-bold text-[var(--ink)]">
        {L(i18n.language, 'Vitória', 'Win', 'Victoire', 'Victoria')}
      </span>
    )
  }
  if (result === 'loss') {
    return (
      <span className="type-tech justify-self-end rounded-sm border border-[var(--border-subtle)] px-2 py-0.5 text-label font-bold text-[var(--text-muted)]">
        {L(i18n.language, 'Derrota', 'Loss', 'Défaite', 'Derrota')}
      </span>
    )
  }
  return (
    <span className="type-tech justify-self-end rounded-sm border border-[var(--border-subtle)] px-2 py-0.5 text-label font-bold text-[var(--text-muted)]">
      NC
    </span>
  )
}

function lastWord(fullName: string) {
  return fullName.trim().split(' ').slice(-1)[0] ?? fullName
}

function MeetingRow({ meeting, fighterA, fighterB }: { meeting: FightRecord; fighterA: string; fighterB: string }) {
  const { i18n } = useTranslation()
  const winnerName = meeting.result === 'win' ? fighterA : meeting.result === 'loss' ? fighterB : null

  return (
    <article className="surface-card rounded-sm p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[var(--text-main)]">{meeting.event_name}</h3>
        {meeting.date ? (
          <span className="theme-muted inline-flex items-center gap-1.5 text-xs">
            <CalendarDays className="h-3.5 w-3.5" />
            {formatDate(meeting.date, i18n.language)}
          </span>
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        {winnerName ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-main)]">
            <Trophy className="h-4 w-4 text-[var(--ink)]" />
            {winnerName} {L(i18n.language, 'venceu', 'won', 'a gagné', 'ganó')}
          </span>
        ) : (
          <span className="theme-muted">{L(i18n.language, 'Sem resultado oficial', 'No official result', 'Pas de résultat officiel', 'Sin resultado oficial')}</span>
        )}
        {meeting.weight_class ? <span className="selector-chip">{getDivisionName(meeting.weight_class, i18n.language)}</span> : null}
      </div>

      <p className="theme-muted mt-1.5 text-xs">{formatMethod(meeting, i18n.language)} {meeting.round ? `· R${meeting.round}` : ''} {meeting.time ?? ''}</p>
    </article>
  )
}

function formatDate(date: string, lang: string = 'en-US'): string {
  const parsed = new Date(`${date}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return date
  return parsed.toLocaleDateString(localeTag(lang), { year: 'numeric', month: 'short', day: 'numeric' })
}

function formatMethod(meeting: FightRecord, language: string | boolean = false): string {
  return formatMethodLabel(meeting.method, meeting.method_detail, language) ?? L(language, 'Resultado a definir', 'Result pending', 'Résultat en attente', 'Resultado pendiente')
}
