import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import './career-history.css'
import { useSearchParams } from 'react-router-dom'
import { formatFighterRecord } from '../shared/components/FighterRecords'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'
import { profileSlug,sharedOpponents } from '../shared/data/unified'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { L, localeTag } from '../i18n/lang'
import { measure, useFormats } from '../shared/data/measurements'
import { formatDate } from '../shared/data/orgFormat'
import { getDivisionName } from '../shared/data/divisions'
import { getFighterPerformance, getOrgFighterFights } from '../shared/services/api'
import { mergeBouts, searchPeople, summary, useDirectory, type Person, type Bout } from '../shared/data/unified'
import { STAT_TITLE_TABLES, localizedLabel } from '../shared/data/recordBookLabels'
import type { FightRecord } from '../shared/types/api'

export async function loadCareer(person: Person) {
  const sources = [...Object.entries(person.names), ...(person.aliases ?? [])]
  const upcoming: { date: string; opponent: string; event: string }[] = []
  const results = await Promise.allSettled(
    sources.map(async ([org, name]): Promise<[string, FightRecord[]]> => {
      if (org === 'ufc') {
        const p = await getFighterPerformance(name)
        if (p.next_fight)
          upcoming.push({
            date: p.next_fight.event_date,
            event: p.next_fight.event_name,
            opponent: p.next_fight.opponent,
          })
        return [org, p.career_timeline]
      }
      const fights = await getOrgFighterFights(org, name)
      for (const f of fights)
        if (f.date && !f.result && !f.outcome && !f.method)
          upcoming.push({ date: f.date, event: f.event_name, opponent: f.opponent })
      return [org, fights]
    }),
  )
  const today = new Date().toLocaleDateString('sv-SE')
  return {
    rows: mergeBouts(results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))),
    partial: results.some((r) => r.status === 'rejected'),
    next: upcoming.filter((f) => f.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0],
  }
}
type Career = Awaited<ReturnType<typeof loadCareer>>
function displayName(person: Person) {
  return person.names.ufc ?? Object.values(person.names)[0]
}
function measurements(person: Person, l: string, current: ReturnType<typeof useFormats>['current']) {
  return [
    [L(l, 'Altura', 'Height', 'Taille', 'Altura'), measure(person.height_cm, 'height', current, localeTag(l))],
    [L(l, 'Peso', 'Weight', 'Poids', 'Peso'), measure(person.weight_lbs, 'weight', current, localeTag(l))],
    [L(l, 'Envergadura', 'Reach', 'Allonge', 'Alcance'), measure(person.reach_cm, 'reach', current, localeTag(l))],
  ]
}
export function Measurements({ person }: { person: Person }) {
  const { current } = useFormats()
  const {
    i18n: { language: l },
  } = useTranslation()
  return (
    <div className="flex flex-wrap gap-x-4 text-sm text-[var(--muted)]">
      {measurements(person, l, current)
        .filter(([, v]) => v !== '—')
        .map(([k, v]) => (
          <span key={k}>
            {k} <b>{v}</b>
          </span>
        ))}
    </div>
  )
}
export function Compare({ person, data }: { person: Person; data: Career }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const directory = useDirectory()
  const [query, set] = useState('')
  const [params, write] = useSearchParams()
  const rawId=params.get('vs')||''
  const id=(directory&&rawId&&profileSlug(directory,rawId))||rawId
  function choose(slug: string) {
    const next = new URLSearchParams(params)
    if (slug) next.set('vs', slug)
    else next.delete('vs')
    write(next, { replace: true })
  }
  const [copied, copy] = useState('')
  const [loaded, save] = useState<{ id: string; data: Career } | null>(null)
  const other = directory && Object.hasOwn(directory, id) && directory[id] !== person ? directory[id] : undefined
  const { current } = useFormats()
  useEffect(() => {
    if (!other) return
    let live = true
    loadCareer(other).then((result) => {
      if (live) save({ id, data: result })
    })
    return () => {
      live = false
    }
  }, [other, id])
  const label = L(
    l,
    'Buscar outro atleta',
    'Find another fighter',
    'Chercher un autre athlète',
    'Buscar otro atleta',
  )
  function metrics(p: Person, c: Career) {
    const s = summary(c.rows)
    return [
      ...measurements(p, l, current),
      [
        L(
          l,
          'Lutas de MMA documentadas',
          'Recorded MMA fights',
          'Combats de MMA recensés',
          'Peleas de MMA registradas',
        ),
        String(s.total),
      ],
      [L(l, 'Vitórias', 'Wins', 'Victoires', 'Victorias'), String(s.wins)],
      [L(l, 'Derrotas', 'Losses', 'Défaites', 'Derrotas'), String(s.losses)],
      [L(l, 'Empates', 'Draws', 'Nuls', 'Empates'), String(s.draws)],
      ['NC', String(s.nc)],
    ]
  }
  const a = metrics(person, data)
  const b = other && loaded?.id === id ? metrics(other, loaded.data) : null
  const common = b && loaded ? sharedOpponents(data.rows, loaded.data.rows) : []
  return (
    <section className="space-y-3">
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={other ? displayName(other) : query}
        onChange={(e) => {
          set(e.target.value)
          choose('')
        }}
        className="min-h-11 w-full rounded-md border border-[var(--rule)] bg-[var(--panel)] px-3"
      />
      {directory &&
        !other &&
        (id || (query.trim() && !searchPeople(directory, query).some((s) => directory[s] !== person))) && (
          <p role="status">
            {L(
              l,
              'Nenhum outro atleta encontrado',
              'No other fighter found',
              'Aucun autre athlète trouvé',
              'No se encontró otro atleta',
            )}
          </p>
        )}
      {!other && directory && query.trim() && (
        <div className="divide-y divide-[var(--rule)]">
          {searchPeople(directory, query)
            .filter((slug) => directory[slug] !== person)
            .map((slug) => (
              <button
                key={slug}
                className="block min-h-11 w-full text-left hover:underline"
                onClick={() => {
                  choose(slug)
                  set('')
                }}
              >
                {displayName(directory[slug])} · {Object.keys(directory[slug].names).join(' / ').toUpperCase()}
              </button>
            ))}
        </div>
      )}
      {other &&
        (!b ? (
          <LoadingSkeleton />
        ) : (
          <>
            {(data.partial || loaded?.data.partial) && (
              <p>{L(l, 'Dados parciais', 'Partial data', 'Données partielles', 'Datos parciales')}</p>
            )}
            <table className="w-full table-fixed text-center text-sm [overflow-wrap:anywhere]">
              <thead>
                <tr>
                  <th>{displayName(person)}</th>
                  <th>MMA</th>
                  <th>{displayName(other)}</th>
                </tr>
              </thead>
              <tbody>
                {a.map(([k, v], i) => (
                  <tr className="border-b border-[var(--rule)]" key={k}>
                    <td className="py-3">{v}</td>
                    <th>{k}</th>
                    <td>{b[i][1]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button
              className="ghost-action px-3"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.href)
                  copy(id)
                } catch {
                  window.prompt('URL', location.href)
                }
              }}
            >
              {copied === id
                ? L(l, 'Link copiado', 'Link copied', 'Lien copié', 'Enlace copiado')
                : L(
                    l,
                    'Copiar link da comparação',
                    'Copy comparison link',
                    'Copier le lien de comparaison',
                    'Copiar enlace de comparación',
                  )}
            </button>
            <h3 className="text-lg font-bold">
              {L(l, 'Adversários em comum', 'Common opponents', 'Adversaires communs', 'Rivales en común')} ·{' '}
              {common.length}
            </h3>
            {common.length > 0 && (
              <table className="w-full table-fixed text-center text-sm [overflow-wrap:anywhere]">
                <thead>
                  <tr>
                    <th>{displayName(person)}</th>
                    <th>MMA</th>
                    <th>{displayName(other)}</th>
                  </tr>
                </thead>
                <tbody>
                  {common.map((row) => (
                    <tr key={row.name} className="border-b border-[var(--rule)]">
                      <td>{formatFighterRecord(row.left, l)}</td>
                      <th className="py-3">{row.name}</th>
                      <td>{formatFighterRecord(row.right, l)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        ))}
    </section>
  )
}

export function Timeline({ rows, renderBout }: { rows: Bout[]; renderBout: (f: Bout, i: number) => ReactNode }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const phases: { org: string; division: string; first: string; last: string; bouts:Bout[] }[] = []
  for (const f of [...rows].reverse()) {
    const division = getDivisionName(f.weight_class, l)
    if(!f.date) continue
    const prev = phases.at(-1)
    if (prev && prev.org === f.promotion && (!division || !prev.division || prev.division === division)) {
      prev.bouts.push(f)
      prev.last = f.date
      prev.division ||= division
    } else phases.push({ org: f.promotion, division, first: f.date, last: f.date, bouts:[f] })
  }
  return (
    <ol className="career-history">
      {phases.reverse().map((phase, i) => {
        const count = phase.bouts.length
        const unit = count === 1
          ? L(l, 'luta', 'fight', 'combat', 'pelea')
          : L(l, 'lutas', 'fights', 'combats', 'peleas')
        return (
          <li key={phase.org + phase.first + i}>
            <details className="career-phase" open={i === 0}>
              <summary>
                <span className="career-category">
                  {phase.org && <strong>{phase.org}</strong>}
                  {phase.division && <span>{phase.division}</span>}
                </span>
                <span className="career-period">
                  {formatDate(phase.first, true, l)}
                  {phase.last !== phase.first && ' – ' + formatDate(phase.last, true, l)}
                </span>
                <span className="career-count">{count} {unit}</span>
                <ChevronDown size={18} aria-hidden />
              </summary>
              <ul>{[...phase.bouts].reverse().map(renderBout)}</ul>
            </details>
          </li>
        )
      })}
    </ol>
  )
}

export function Achievements({ person, rows, filter }: { person: Person; rows: Bout[]; filter: string }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  let streak = 0,
    best = 0
  for (const f of rows) {
    if (f.discipline && f.discipline.toUpperCase() !== 'MMA') continue
    streak = f.result === 'win' ? streak + 1 : 0
    best = Math.max(streak, best)
  }
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {best > 1 && (
        <p className="rounded-md bg-[var(--panel)] p-3">
          {L(
            l,
            'Maior sequência de vitórias registrada',
            'Longest recorded win streak',
            'Plus longue série de victoires recensée',
            'Mayor racha de victorias registrada',
          )}{' '}
          · <b>{best}</b>
        </p>
      )}
      {(!filter || filter === 'UFC') && (
        <>
          {person.hof && (
            <b className="p-3">
              {L(
                l,
                'Hall da Fama do UFC',
                'UFC Hall of Fame',
                'Temple de la renommée de l’UFC',
                'Salón de la Fama de UFC',
              )}
            </b>
          )}
          {person.leaders?.map(([key, title, value]) => (
            <p className="rounded-md bg-[var(--panel)] p-3" key={key}>
              UFC · {localizedLabel(l, title, STAT_TITLE_TABLES, key)} · <b>{value}</b>
            </p>
          ))}
        </>
      )}
    </div>
  )
}
