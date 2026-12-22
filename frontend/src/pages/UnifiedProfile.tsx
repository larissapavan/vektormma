import { Performance } from './Performance'
import series from '../seo/seriesIndex'
import { fightPath } from '../seo/athletes'
import {RatingLine,RoundBreakdown} from './AnalysisPanels'
import {Scouting} from "../shared/components/Scouting"
import { useVisit } from '../shared/components/Personal'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'
import { profileSlug, disputed, rivalries } from '../shared/data/unified'
import { loadCareer, Compare, Timeline, Achievements, Measurements } from './CareerPanels'
import { EditorialFighterDossier } from '../shared/components/editorial/EditorialFighterDossier'
import { useFormats } from '../shared/data/measurements'
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { L } from '../i18n/lang'
import { Follow } from '../shared/components/Watch'
import { FighterAvatar } from '../shared/components/FighterAvatar'
import { formatFighterRecord } from '../shared/components/FighterRecords'
import { OrgFightLine } from '../shared/components/OrgFightLine'
import { getDivisionName } from '../shared/data/divisions'
import { disciplineLabel, formatDate } from '../shared/data/orgFormat'
import { ORGS, type OrgId } from '../shared/data/orgs'
import { watchKeys, professional, findPerson, summary, useDirectory, type Person } from '../shared/data/unified'
import { useSpoilers } from '../shared/hooks/useSpoilers'
import { NotFound } from './NotFound'

export default function UnifiedProfile() {
  const { slug = '' } = useParams()
  const location = useLocation()
  const directory = useDirectory()
  const {
    i18n: { language: l },
  } = useTranslation()
  if (directory === undefined) return <LoadingSkeleton />
  if (!directory)
    return (
      <p role="alert">
        {L(
          l,
          'Falha ao carregar o perfil.',
          'Profile unavailable.',
          'Profil indisponible.',
          'Perfil no disponible.',
        )}
      </p>
    )
  const canonical = profileSlug(directory, slug)
  if (!canonical) return <NotFound />
  if (canonical !== slug)
    return <Navigate replace to={'/fighters/' + canonical + location.search + location.hash} />
  return <Career key={slug} person={directory[slug]} />
}

function RecordSource({source, url}: {source: OrgId | 'sherdog' | 'editorial'; url?: string}) {
  if (source === 'editorial') return <>Vektor MMA</>
  if (source !== 'sherdog') return <>{ORGS[source].shortName}</>
  return url?.startsWith('https://www.sherdog.com/fighter/')
    ? <a href={url} className="underline underline-offset-4" target="_blank" rel="noopener noreferrer">Sherdog ↗</a>
    : <>Sherdog</>
}

function Career({ person }: { person: Person }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const directory = useDirectory()
  const navigate = useNavigate()
  const hidden = useSpoilers()
  const [data, setData] = useState<Awaited<ReturnType<typeof loadCareer>> | null>(null)
  const [filter, select] = useState('')
  useFormats()
  const [params, setParams] = useSearchParams()
  const keys = ['overview', 'career', 'statistics', 'achievements', 'matchups', 'analysis', 'compare']
  const tab = Math.max(0, keys.indexOf(params.get('tab') ?? ''))
  const change = (i: number) => {
    select('')
    setParams(i ? { tab: keys[i] } : {}, { replace: true })
  }
  const [attempt, retry] = useState(0)
  const name = person.names.ufc ?? Object.values(person.names)[0]
  const { slug = '' } = useParams()
  useVisit(slug, name)
  useEffect(() => {
    let live = true
    loadCareer(person).then((result) => {
      if (live) setData(result)
    })
    return () => {
      live = false
    }
  }, [person, name, attempt])
  const rows = data?.rows ?? []
  const recordSource = professional(person, rows)
  const documented = summary(rows)
  const same =
    recordSource &&
    recordSource.wins === documented.wins &&
    recordSource.losses === documented.losses &&
    recordSource.draws === documented.draws &&
    recordSource.nc === documented.nc
  const showLastFight = same || recordSource?.source === 'editorial'
  const promos = [...new Set(rows.map((r) => r.promotion))]
  const filtered = rows.filter((f) => !filter || f.promotion === filter)
  const visible = tab === 3 ? filtered.filter((f) => f.title_fight) : tab === 0 ? filtered.filter(f=>!f.discipline||f.discipline.toUpperCase()==='MMA').slice(0, 5) : filtered
  const renderBout = (f: (typeof rows)[number], i: number) => {
    const org = Object.values(ORGS).find((o) => o.shortName === f.promotion)
    const target = org && findPerson(directory, org.id, f.opponent)
    return (
      <OrgFightLine
        key={i}
        fight={f}
        knownOpponent={!!target}
        grouped={tab === 1 || tab === 5}
        onSelect={() => target && navigate('/fighters/' + target[0])}
      />
    )
  }
  const tabs = [
    L(l, 'Visão geral', 'Overview', 'Aperçu', 'Resumen'),
    L(l, 'Carreira', 'Career', 'Carrière', 'Carrera'),
    L(l, 'Estatísticas', 'Statistics', 'Statistiques', 'Estadísticas'),
    L(l, 'Conquistas', 'Achievements', 'Palmarès', 'Logros'),
    L(l, 'Confrontos', 'Matchups', 'Confrontations', 'Enfrentamientos'),
    L(l, 'Análise', 'Analysis', 'Analyse', 'Análisis'),
    L(l, 'Comparar', 'Compare', 'Comparer', 'Comparar'),
  ]
  const card = 'rounded-lg border border-[var(--rule)] bg-[var(--panel)] p-4'
  return (
    <article className="profile-view mx-auto max-w-5xl space-y-5">
      <header className={card + ' profile-banner flex flex-wrap items-center gap-4'}>
        <div className="grid min-w-0 flex-[1_1_25rem] grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 sm:gap-x-4">
          <FighterAvatar
            priority
            name={name}
            imageUrl={person.photo}
            className="profile-photo size-24 sm:row-span-2 sm:size-36"
          />
          <div>
            <p className="text-sm text-[var(--muted)]">
              {Object.keys(person.names)
                .map((id) => ORGS[id as OrgId].shortName)
                .join(' · ')}
            </p>
            <h1 className="font-display text-3xl leading-tight [overflow-wrap:anywhere] sm:text-4xl lg:text-5xl">
              {name}
            </h1>
          </div>
          <div className="col-span-2 flex flex-wrap items-center gap-x-3 sm:col-span-1">
            <Follow id={watchKeys(person)[0]} />
            {person.nick?.[0] && <span className="text-sm italic text-[var(--muted)]">“{person.nick[0]}”</span>}
          </div>
        </div>
        {!hidden && data && (rows.length > 0 || recordSource) && (
          <div className="profile-stats grid min-w-0 flex-[1_1_27rem] grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3 [overflow-wrap:anywhere]">
            {recordSource && (
              <div>
                <span className="text-sm text-[var(--muted)]">
                  {L(
                    l,
                    'Cartel profissional',
                    'Professional record',
                    'Palmarès professionnel',
                    'Récord profesional',
                  )}
                </span>
                <p className="font-display text-3xl">{formatFighterRecord(recordSource, l)}</p>
                {recordSource.checked && <small className="text-[var(--muted)]">
                  {L(l,'Verificado em','Checked on','Vérifié le','Verificado el')} {formatDate(recordSource.checked, true, l)}
                </small>}
              </div>
            )}
            {rows.length > 0 && <div>
              <span className="text-sm text-[var(--muted)]">
                {showLastFight
                  ? L(l, 'Última luta', 'Last fight', 'Dernier combat', 'Última pelea')
                  : L(
                      l,
                      'MMA · lutas documentadas',
                      'MMA · recorded fights',
                      'MMA · combats recensés',
                      'MMA · peleas registradas',
                    )}
              </span>
              <p className="font-display text-3xl">
                {showLastFight ? rows[0].opponent : formatFighterRecord(documented, l)}
              </p>
              <small>
                {formatDate(rows[0].date, true, l)} · {showLastFight ? rows[0].promotion : rows[0].opponent}
              </small>
            </div>}
          </div>
        )}
        {!hidden && disputed(person, rows) && (
          <details className="basis-full text-sm">
            <summary className="cursor-pointer py-2 font-semibold">
              {L(
                l,
                'Cartel em revisão · as fontes divergem',
                'Record under review · sources disagree',
                'Palmarès à vérifier · les sources divergent',
                'Récord en revisión · las fuentes difieren',
              )}
            </summary>
            {person.records?.map((r) => (
              <p key={r.source}>
                <RecordSource {...r} /> ·{' '}
                {formatFighterRecord({ ...r, total: r.wins + r.losses + r.draws + r.nc }, l)}{' '}
                {r.checked && ' · ' + formatDate(r.checked, true, l)}
              </p>
            ))}
          </details>
        )}
        {!hidden && recordSource && data && <small className="edition-source">
          <RecordSource {...recordSource} />
          {' · '}{documented.total}/{recordSource.total} {L(l,'lutas documentadas','documented bouts','combats documentés','peleas documentadas')}
        </small>}
      </header>
      {!data ? (
        <LoadingSkeleton />
      ) : hidden ? (
        <p>{L(l, 'Resultados ocultos', 'Results hidden', 'Résultats masqués', 'Resultados ocultos')}</p>
      ) : (
        <>
          {data.partial && (
            <button className="ghost-action px-3" onClick={() => retry(attempt + 1)}>
              {L(
                l,
                'Dados parciais · tentar novamente',
                'Partial data · retry',
                'Données partielles · réessayer',
                'Datos parciales · reintentar',
              )}
            </button>
          )}
          {tab === 0 && (
            <>
              <Measurements person={person} />
              {visible.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <strong>Vektor Form</strong><span>{L(l, 'Mais recentes', 'Latest bouts', 'Derniers combats', 'Últimos combates')}</span>
                  {visible.map((f, i) => {
                    const draw = /draw/i.test(f.outcome || f.method || '')
                    const code =
                      f.result === 'win'
                        ? L(l, 'V', 'W', 'V', 'V')
                        : f.result === 'loss'
                          ? L(l, 'D', 'L', 'D', 'D')
                          : draw
                            ? L(l, 'E', 'D', 'N', 'E')
                            : /no.?contest|^nc$/i.test(f.outcome || f.method || '')
                              ? 'NC'
                              : '–'
                    return (
                      <span
                        key={i}
                        title={f.opponent + ' · ' + f.date}
                        className={
                          'grid size-8 place-items-center rounded text-xs font-bold text-white ' +
                          (f.result === 'win'
                            ? 'bg-emerald-800'
                            : f.result === 'loss'
                              ? 'bg-red-800'
                              : 'bg-slate-600')
                        }
                      >
                        {code}
                        <span className="sr-only"> {f.opponent}</span>
                      </span>
                    )
                  })}
                </div>
              )}
              {recordSource && !same && recordSource.total > documented.total && (
                <p className="text-sm text-[var(--muted)]">
                  {L(
                    l,
                    'O cartel profissional inclui lutas sem ficha detalhada no Vektor.',
                    'The professional record includes fights without detailed results on Vektor.',
                    'Le bilan professionnel inclut des combats sans fiche détaillée sur Vektor.',
                    'El récord profesional incluye peleas sin ficha detallada en Vektor.',
                  )}
                </p>
              )}
              {data.next && (
                <p className={card}>
                  <b>
                    {L(l, 'Próxima luta', 'Next fight', 'Prochain combat', 'Próxima pelea')} · {data.next.opponent}
                  </b>{' '}
                  · {data.next.event} · {formatDate(data.next.date, true, l)}
                </p>
              )}
            </>
          )}
          <div className="flex flex-wrap items-center gap-x-4 border-b border-[var(--rule)]">
            {tabs.map((label, i) => (
              <button
                key={label}
                aria-pressed={tab === i}
                className="min-h-11 border-b-2 border-transparent text-sm font-medium aria-pressed:border-current aria-pressed:font-bold"
                onClick={() => change(i)}
              >
                {label}
              </button>
            ))}
            {tab < 5 && (
              <select
                className="my-2 min-h-11 max-w-full rounded-md border border-[var(--rule)] bg-[var(--panel)] px-3 text-sm sm:ml-auto"
                value={filter}
                onChange={(e) => select(e.target.value)}
                aria-label={L(l, 'Organização', 'Organization', 'Organisation', 'Organización')}
              >
                <option value="">
                  {L(
                    l,
                    'Todas as organizações',
                    'All promotions',
                    'Toutes les organisations',
                    'Todas las organizaciones',
                  )}
                </option>
                {promos.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            )}
          </div>
          {tab===0 && person.names.ufc && !filter && <RatingLine name={person.names.ufc}/>}
          {tab===2 && <RoundBreakdown rows={filtered}/>}
          {person.names.ufc && (tab === 2 || tab === 5 || tab === 6) && <Performance initial={[name]}/>}
          {tab === 2 && <Scouting name={name} rows={filtered}/>}
          {tab === 1 && <Timeline key={filter} rows={filtered} renderBout={renderBout} />}
          {tab === 3 && <Achievements person={person} rows={filtered} filter={filter} />}
          {tab === 5 && person.names.ufc && <EditorialFighterDossier initialFighterName={name} embedded />}
          {tab === 5 && !person.names.ufc && (
            <>
              <Measurements person={person} />
              <Achievements person={person} rows={rows} filter="" />
              <Timeline rows={rows} renderBout={renderBout} />
            </>
          )}
          {tab === 6 && <Compare person={person} data={data} />}
          {(tab === 0 || tab === 2 || (tab === 5 && !person.names.ufc)) && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {promos
                .filter((p) => !filter || filter === p)
                .map((p) => {
                  const fights = rows.filter((f) => f.promotion === p)
                  const record = summary(fights)
                  const wins = fights.filter(
                    (f) => f.result === 'win' && (!f.discipline || f.discipline.toUpperCase() === 'MMA'),
                  )
                  return (
                    <section className={card} key={p}>
                      <h2 className="text-xl font-bold">{p}</h2>
                      <span className="text-sm text-[var(--muted)]">
                        {[...new Set([fights.at(-1)?.date?.slice(0, 4), fights[0].date?.slice(0, 4)])].join(' – ')}
                      </span>
                      {record.total > 0 && (
                        <p className="text-lg font-bold">{formatFighterRecord(record, l)} · {L(l,'MMA nesta organização','MMA in this promotion','MMA dans cette organisation','MMA en esta organización')}</p>
                      )}
                      {record.total !== fights.length && (
                        <p>{[...new Set(fights.map((f) => f.discipline && disciplineLabel(f.discipline, l)).filter(Boolean))].join(' · ')}</p>
                      )}
                      {tab === 2 && record.total > 0 && (
                        <p className="text-sm">
                          {wins.filter((f) => /KO|knockout/i.test(f.method ?? '')).length} KO/TKO ·{' '}
                          {wins.filter((f) => /sub/i.test(f.method ?? '')).length} SUB ·{' '}
                          {wins.filter((f) => /dec/i.test(f.method ?? '')).length} DEC
                        </p>
                      )}
                    </section>
                  )
                })}
            </div>
          )}
          {tab === 3 &&
            (!filter || filter === 'UFC') &&
            person.reigns?.map(([date, division, count, kind]) => (
              <p key={date + division} className={card}>
                🏆 UFC {kind === 'interim' ? L(l, 'Interino', 'Interim', 'Intérimaire', 'Interino') : ''} ·{' '}
                {getDivisionName(division, l)} · {formatDate(date, true, l)} ·{' '}
                {L(l, 'Defesas', 'Defenses', 'Défenses', 'Defensas')} {count}
              </p>
            ))}
          {tab === 4 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {rivalries(filtered).map(([n, bouts]) => {
                const path = [fightPath(name, n), fightPath(n, name)].find(key => series[key])
                return (
                  <details key={n} className={card}>
                    <summary className="cursor-pointer font-semibold">
                      {n} · {formatFighterRecord(summary(bouts), l)}
                    </summary>
                    {path && person.names.ufc && (
                      <Link className="underline" to={path}>
                        {L(l, 'Histórico no UFC', 'UFC fight history', 'Historique UFC', 'Historial en UFC')}
                      </Link>
                    )}
                    <ul>
                      {bouts.map((f, i) => (
                        <OrgFightLine key={i} fight={f} knownOpponent={false} onSelect={() => {}} />
                      ))}
                    </ul>
                  </details>
                )
              })}
            </div>
          ) : (
            tab < 5 &&
            tab !== 2 && tab !== 1 && (
              <ul className="divide-y divide-[var(--rule)]">
                {visible.map(renderBout)}
              </ul>
            )
          )}
          {tab < 5 && !(tab === 4 ? rivalries(filtered) : visible).length && (
            <p>
              {L(
                l,
                'Nenhuma luta registrada neste filtro.',
                'No recorded bouts for this filter.',
                'Aucun combat pour ce filtre.',
                'No hay peleas para este filtro.',
              )}
            </p>
          )}
        </>
      )}
    </article>
  )
}
