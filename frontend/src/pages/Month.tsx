import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { L, localeTag } from '../i18n/lang'
import { agendaDayInZone } from '../shared/data/agenda'
import { getMmaAgenda } from '../shared/services/api'
import { ORG_LIST, ORGS, type OrgId } from '../shared/data/orgs'
import type { MmaAgendaEvent } from '../shared/types/api'
import { useWatch } from '../shared/data/watch'

type Card = MmaAgendaEvent & { disciplines?: string[]; has_title?: boolean }
export default function Month() {
  const {
    i18n: { language: l },
  } = useTranslation()
  const lang = localeTag(l)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const [now] = useState(() => new Date())
  const [cursor, move] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1))
  const [selected, choose] = useState('')
  const [org, league] = useState('')
  const [country, where] = useState('')
  const [sport, mode] = useState('')
  const [priority, focus] = useState('')
  const { matched } = useWatch()
  const start = agendaDayInZone(cursor)
  const days = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()
  const key = (n: number) => start.slice(0, 8) + String(n).padStart(2, '0')
  const end = key(days)
  const [loaded, set] = useState<{ start: string; events: Card[] | null }>()
  useEffect(() => {
    const c = new AbortController()
    async function read(upcoming: boolean) {
      const events: Card[] = []
      for (let offset = 0; ; offset += 200) {
        const page = await getMmaAgenda({ upcoming, start, end, offset, limit: 200, time_zone: zone }, c.signal)
        events.push(...page.events)
        if (offset + 200 >= page.total) return events
      }
    }
    Promise.all([read(false), read(true)])
      .then((groups) =>
        set({ start, events: [...new Map(groups.flat().map((e) => [e.org + '|' + e.id, e])).values()] }),
      )
      .catch(() => {
        if (!c.signal.aborted) set({ start, events: null })
      })
    return () => c.abort()
  }, [start, end, zone])
  const events = loaded?.start === start ? loaded?.events : undefined
  const countries = new Intl.DisplayNames(lang, { type: 'region' })
  const dateOf = (e: Card) => (e.starts_at ? agendaDayInZone(new Date(e.starts_at), zone) : e.date || '')
  const cards = (events || [])
    .filter(
      (e) =>
        (!org || org === e.org) &&
        (!country || country === e.country) &&
        (!sport || e.disciplines?.includes(sport)) &&
        (!priority ||
          (priority === 'title'
            ? e.has_title
            : matched[e.org] || e.fighters?.some((n) => matched[e.org + '|' + n]))),
    )
    .sort((a, b) => dateOf(a).localeCompare(dateOf(b)) || (a.starts_at || '').localeCompare(b.starts_at || ''))
  const all = L(l, 'Todos', 'All', 'Tous', 'Todos')
  function filter(label: string, value: string, change: (v: string) => void, options: string[][]) {
    return (
      <label>
        {label}
        <select
          value={value}
          onChange={(e) => {
            change(e.target.value)
            choose('')
          }}
        >
          <option value="">{all}</option>
          {options.map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </label>
    )
  }
  function shift(n: number) {
    move(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1))
    where('')
    mode('')
    choose('')
  }
  const visible = cards.filter((e) => !selected || dateOf(e) === selected)
  return (
    <section className="ops month">
      <h1 className="font-display text-4xl">
        {L(l, 'Calendário de MMA', 'MMA calendar', 'Calendrier MMA', 'Calendario de MMA')}
      </h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {filter(
          L(l, 'Organização', 'Promotion', 'Organisation', 'Organización'),
          org,
          league,
          ORG_LIST.map((o) => [o.id, o.shortName]),
        )}
        {filter(
          L(l, 'País do evento', 'Host country', 'Pays hôte', 'País anfitrión'),
          country,
          where,
          [
            ...new Set(
              (events || []).map((e) => e.country).filter((v): v is string => !!v && /^[A-Z]{2}$/.test(v)),
            ),
          ]
            .sort()
            .map((v) => [v, countries.of(v) || v]),
        )}
        {filter(
          L(l, 'Modalidade', 'Discipline', 'Discipline', 'Disciplina'),
          sport,
          mode,
          [...new Set((events || []).flatMap((e) => e.disciplines || []))].map((v) => [v, v]),
        )}
        {filter(L(l, 'Destaques', 'Highlights', 'Sélection', 'Destacados'), priority, focus, [
          ['title', L(l, 'Cinturão', 'Title bouts', 'Titres', 'Títulos')],
          ['follow', L(l, 'Seguindo', 'Following', 'Suivis', 'Siguiendo')],
        ])}
      </div>
      <div className="flex items-center justify-between">
        <button
          className="ghost-action size-11"
          aria-label={L(l, 'Mês anterior', 'Previous month', 'Mois précédent', 'Mes anterior')}
          onClick={() => shift(-1)}
        >
          ‹
        </button>
        <h2 aria-live="polite">{cursor.toLocaleDateString(lang, { month: 'long', year: 'numeric' })}</h2>
        <button
          className="ghost-action size-11"
          aria-label={L(l, 'Próximo mês', 'Next month', 'Mois suivant', 'Mes siguiente')}
          onClick={() => shift(1)}
        >
          ›
        </button>
      </div>
      <div className="month-grid">
        {Array.from({ length: 7 }, (_, i) => (
          <small key={i}>{new Date(2024, 0, 1 + i).toLocaleDateString(lang, { weekday: 'short' })}</small>
        ))}
        {Array.from({ length: days }, (_, i) => {
          const day = key(i + 1),
            items = cards.filter((e) => dateOf(e) === day)
          return (
            <button
              key={day}
              disabled={!items.length}
              aria-label={day + ' · ' + items.length + L(l, ' eventos', ' events', ' événements', ' eventos')}
              aria-pressed={selected === day}
              style={{ gridColumnStart: i === 0 ? ((cursor.getDay() + 6) % 7) + 1 : undefined }}
              onClick={() => choose(day === selected ? '' : day)}
            >
              <b>{i + 1}</b>
              {items.length > 0 && (
                <span>
                  <span className="max-md:hidden">{ORGS[items[0].org as OrgId]?.shortName} · </span>
                  {items.length}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <small>
        {zone} ·{' '}
        {L(
          l,
          'Horários locais quando disponíveis',
          'Local times when available',
          'Heures locales si disponibles',
          'Horario local cuando esté disponible',
        )}
      </small>
      {selected && (
        <button className="ghost-action px-4" onClick={() => choose('')}>
          {all}
        </button>
      )}
      {!visible.length && (
        <p role="status">
          {events === undefined
            ? '…'
            : events === null
              ? L(l, 'Falha ao carregar', 'Load failed', 'Échec du chargement', 'Error de carga')
              : L(l, 'Sem eventos neste filtro.', 'No matching events.', 'Aucun événement.', 'Sin eventos.')}
        </p>
      )}
      {visible.map((e) => {
        const body = (
          <>
            <small>
              {new Date(dateOf(e) + 'T12:00:00').toLocaleDateString(lang, {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}{' '}
              {e.starts_at
                ? new Date(e.starts_at).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })
                : ''}{' '}
              · {e.location}
            </small>
            <strong>{e.name}</strong>
          </>
        )
        return e.path.startsWith('https://') ? (
          <a key={e.path} href={e.path}>
            {body}
          </a>
        ) : (
          <Link key={e.org + e.id} to={e.path}>
            {body}
          </Link>
        )
      })}
    </section>
  )
}
