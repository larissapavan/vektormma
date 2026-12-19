import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Award } from 'lucide-react'
import { L } from '../i18n/lang'
import {
  getEventPage,
  hasMembershipSession,
  leagueBoard,
  submitChoice,
  type LeagueChoice,
  type RankedResult,
} from '../shared/services/api'
import { standings } from '../shared/data/league'
import type { EventSummary } from '../shared/types/api'

type Ticket = LeagueChoice & { player: string; slug: string }
const key = 'vektor:league:v1'
function locked(start: string) {
  return Date.parse(start) <= Date.now()
}
function tickets(): Ticket[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(data)
      ? data.filter(
          (t) => t && ['player', 'day', 'slug', 'a', 'b', 'winner'].every((k) => typeof t[k] === 'string'),
        )
      : []
  } catch {
    return []
  }
}
export function League({ events }: { events: EventSummary[] }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const [period, periodSet] = useState('all')
  const [name, setName] = useState('')
  const [slug, select] = useState('')
  const [saved, save] = useState(tickets)
  const [scores, setScores] = useState<RankedResult[]>([])
  const [online, setOnline] = useState(false)
  const [board, setBoard] = useState<Awaited<ReturnType<typeof leagueBoard>>>()
  const [error, fail] = useState(false)
  const [busy, setBusy] = useState(false)
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 10000)
    const sync = () => save(tickets())
    window.addEventListener('storage', sync)
    return () => {
      clearInterval(timer)
      window.removeEventListener('storage', sync)
    }
  }, [])
  useEffect(() => {
    let active = true
    leagueBoard()
      .then((b) => {
        if (active) setBoard(b)
      })
      .catch(() => {
        if (active) setBoard({ enabled: false, mine: [], rows: [] })
      })
    return () => {
      active = false
    }
  }, [])
  const closed = JSON.stringify([
    ...new Set(
      saved.filter((t) => t.day <= new Date(now + 86400000).toISOString().slice(0, 10)).map((t) => t.slug),
    ),
  ])
  useEffect(() => {
    let live = true
    async function load() {
      const local = tickets()
      const rows: RankedResult[] = []
      for (const id of JSON.parse(closed) as string[]) {
        if (!live) return
        const card = await getEventPage(id, true)
        if (!card) continue
        for (const f of [...card.fights].reverse()) {
          if (f.outcome !== 'win' || !f.winner) continue
          for (const t of local.filter(
            (t) =>
              t.slug === id &&
              t.day === card.date &&
              [t.a, t.b].includes(f.fighter_1) &&
              [t.a, t.b].includes(f.fighter_2),
          )) {
            rows.push({
              player: t.player,
              day: t.day,
              correct: t.winner === f.winner,
              model: f.pick?.correct ?? null,
            })
          }
        }
      }
      if (live) setScores(rows)
    }
    load().catch(() => {
      if (live) fail(true)
    })
    return () => {
      live = false
    }
  }, [closed])
  const cards = events.filter((e) => e.slug && e.date && e.starts_at && Date.parse(e.starts_at) > now)
  const card = cards.find((e) => e.slug === slug) ?? cards[0]
  const players = [...new Set(saved.map((t) => t.player))]
  const player = name.trim()
  const ranking = standings(online ? (board?.rows ?? []) : scores, period)
  const active = online ? (board?.mine ?? []) : saved.filter((t) => t.player === player)
  async function pick(a: string, b: string, winner: string) {
    if (!card?.date || !card.slug || !card.starts_at || locked(card.starts_at) || (!online && !player)) return
    const choice = { day: card.date, a, b, winner }
    fail(false)
    setBusy(true)
    try {
      if (online) {
        await submitChoice(choice, card.slug)
        setBoard(await leagueBoard())
      } else {
        const next = tickets().filter(
          (t) => !(t.player === player && t.day === card.date && t.a === a && t.b === b),
        )
        next.push({ ...choice, player, slug: card.slug })
        localStorage.setItem(key, JSON.stringify(next))
        save(next)
      }
    } catch {
      fail(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="arena space-y-4" id="league">
      <h2>{L(l, 'Liga de palpites', 'Picks league', 'Ligue de pronostics', 'Liga de pronósticos')}</h2>
      <p>
        {L(
          l,
          'Liga local para amigos neste navegador. Um ponto por acerto, desempate por aproveitamento. Empates e lutas anuladas não contam.',
          'Local league for friends in this browser. One point per hit, accuracy breaks ties. Draws and no contests excluded.',
          'Ligue locale sur ce navigateur. Un point par réussite, départage au taux de réussite. Nuls et sans décision exclus.',
          'Liga local en este navegador. Un punto por acierto, desempate por precisión. Sin empates ni anulaciones.',
        )}
      </p>
      {board?.enabled && (
        <button className="ghost-action px-4" aria-pressed={online} onClick={() => setOnline(!online)}>
          {online ? 'Online → Local' : 'Local → Online'}
        </button>
      )}
      <div className="arena-tools">
        {['week', 'month', 'all'].map((v, i) => (
          <button key={v} aria-pressed={v === period} onClick={() => periodSet(v)}>
            {
              [
                L(l, 'Semana', 'Week', 'Semaine', 'Semana'),
                L(l, 'Mês', 'Month', 'Mois', 'Mes'),
                L(l, 'Geral', 'Overall', 'Total', 'General'),
              ][i]
            }
          </button>
        ))}
      </div>
      <p className="text-sm text-[var(--muted)]">
        {L(
          l,
          'Semanas começam na segunda-feira (UTC). Medalhas por sequências de 3, 5 e 10 acertos. O placar do Vektor inclui apenas lutas com previsão registrada.',
          'Weeks start Monday (UTC). Earn medals for streaks of 3, 5 and 10. Vektor scores only bouts with recorded predictions.',
          'Semaines dès lundi (UTC). Médailles pour 3, 5 et 10 réussites consécutives. Vektor compte uniquement les pronostics enregistrés.',
          'Semanas desde el lunes (UTC). Medallas por rachas de 3, 5 y 10 aciertos. Vektor solo cuenta pronósticos registrados.',
        )}
      </p>
      {ranking.length ? (
        <ol>
          {ranking.map((p, i) => (
            <li key={p.name} className="arena-row">
              <strong>
                {i + 1}. {p.name} {p.own ? '●' : ''}
              </strong>
              <b>
                {p.right}/{p.count}
              </b>
              <span>Vektor {p.paired ? p.model + '/' + p.paired : '—'}</span>
              <span>
                {L(l, 'Sequência', 'Streak', 'Série', 'Racha')} {p.run}
              </span>
              {p.best >= 3 && (
                <span className="flex gap-1 text-[var(--gold)]">
                  <Award />
                  {p.best >= 10 ? '10+' : p.best >= 5 ? '5+' : '3+'}
                </span>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p>
          {L(
            l,
            'Sem palpites pontuados neste período.',
            'No scored picks this period.',
            'Aucun pronostic évalué.',
            'Sin resultados en este período.',
          )}
        </p>
      )}
      {error && (
        <p role="alert">
          {L(
            l,
            'Não foi possível sincronizar. Atualize a página.',
            'Could not sync. Reload the page.',
            'Échec de synchronisation. Rechargez la page.',
            'No se pudo sincronizar. Recarga la página.',
          )}
        </p>
      )}
      {online && !hasMembershipSession() ? (
        <Link to="/predictor?membership=1#membership">{L(l, 'Entrar', 'Sign in', 'Connexion', 'Entrar')}</Link>
      ) : card ? (
        <details>
          <summary>{L(l, 'Fazer palpites', 'Make picks', 'Pronostiquer', 'Hacer pronósticos')}</summary>
          {online ? (
            <p>
              {L(
                l,
                'Os palpites enviados participam do ranking público com código anônimo.',
                'Submitted picks enter the public ranking under a player code.',
                'Classement public sous un code joueur.',
                'Clasificación pública con código de jugador.',
              )}
            </p>
          ) : (
            <label>
              {L(l, 'Apelido local', 'Local nickname', 'Pseudo local', 'Apodo local')}
              <input
                list="players"
                className="soft-input block w-full p-3"
                maxLength={24}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <datalist id="players">
                {players.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </datalist>
            </label>
          )}
          <select
            className="soft-input my-3 w-full p-3"
            aria-label="UFC"
            value={card.slug ?? ''}
            onChange={(e) => select(e.target.value)}
          >
            {cards.map((c) => (
              <option key={c.slug} value={c.slug ?? ''}>
                {c.name}
              </option>
            ))}
          </select>
          <p>
            {L(l, 'Até', 'Until', 'Jusqu’au', 'Hasta')} {new Date(card.starts_at!).toLocaleString(l)}
          </p>
          {card.fights.map((f) => {
            const [a, b] = [f.fighter_1, f.fighter_2].sort()
            const vote = active.find((t) => t.day === card.date && t.a === a && t.b === b)
            return (
              <div key={a + b} className="arena-tools grid grid-cols-2 py-1">
                {[f.fighter_1, f.fighter_2].map((n) => (
                  <button
                    key={n}
                    disabled={busy || (!online && !player)}
                    aria-pressed={vote?.winner === n}
                    onClick={() => pick(a, b, n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )
          })}
        </details>
      ) : (
        <p>
          {L(
            l,
            'Aguarde um card com horário confirmado.',
            'Waiting for a confirmed start time.',
            'En attente d’un horaire confirmé.',
            'Esperando horario confirmado.',
          )}
        </p>
      )}
    </section>
  )
}
