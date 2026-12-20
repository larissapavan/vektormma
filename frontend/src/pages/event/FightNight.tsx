import { ShareSheet } from '../../shared/components/ShareSheet'
import { Countdown } from '../../shared/components/Personal'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { L } from '../../i18n/lang'
import { setHideSpoilers, useSpoilers } from '../../shared/hooks/useSpoilers'
import { formatProbability } from '../../shared/data/probability'
import { getDivisionName } from '../../shared/data/divisions'
import type { EventPage } from '../../shared/types/api'
import { useUpcomingPicks } from '../../shared/hooks/useUpcomingPicks'
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { calendarLink, googleCalendarLink } from '../../shared/data/reminder'
import { DivisionMark } from '../../shared/components/DivisionMark'

export function FightNight({ event, checked }: { event: EventPage; checked: Date | null }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const hidden = useSpoilers()
  const [open, setOpen] = useState(useLocation().hash === '#fight-night')
  const pickFor = useUpcomingPicks('ufc', open && event.status === 'upcoming')
  const fights = [...event.fights].reverse()
  const pending = fights.filter((f) => f.outcome === 'pending')
  const start = event.starts_at ? Date.parse(event.starts_at) : NaN
  const running =
    event.status === 'in_progress' || (event.status === 'upcoming' && start <= (checked?.getTime() ?? 0))
  if (!fights.length) return null
  return (
    <details className="arena" id="fight-night" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="flex items-center justify-between">
        <strong className="font-display text-3xl">FIGHT NIGHT</strong>
        <span>
          {hidden ? '—' : event.decided + ' / ' + event.total} {open ? '−' : '+'}
        </span>
      </summary>
      {open && (
        <div className="space-y-3 pt-3">
          {event.starts_at && event.status === 'upcoming' && <Countdown start={event.starts_at} />}
          <ShareSheet
            label={L(l,'Exportar card','Export fight card','Exporter la carte','Exportar cartelera')}
            title={event.name}
            lines={fights.map(
              (f) => f.fighter_1 + ' × ' + f.fighter_2 + (!hidden && f.winner ? ' · ' + f.winner : ''),
            )}
          />
          {!hidden && event.picks_resolved > 0 && (
            <ShareSheet
              label={L(l,'Exportar desempenho das previsões','Export prediction results','Exporter les résultats des pronostics','Exportar resultados de pronósticos')}
              title={event.name + ' · ' + event.picks_correct + '/' + event.picks_resolved}
              lines={fights.flatMap((f) =>
                f.pick && f.pick.correct !== null
                  ? [
                      (f.pick.correct ? '✓' : '×') +
                        ' ' +
                        f.pick.predicted_winner +
                        ' · ' +
                        Math.round(100 * f.pick.confidence) +
                        '%',
                    ]
                  : [],
              )}
            />
          )}
          <div className="arena-tools">
            {event.status !== 'past' && event.org_id === 'ufc' && (
              <a target="_blank" rel="noopener noreferrer" href={event.broadcast_br || "https://www.ufc.com.br/events"}>
                {!event.broadcast_br ? L(l, 'Consultar transmissão · UFC Brasil', 'Check coverage · UFC Brazil', 'Diffusion · UFC Brésil', 'Consultar transmisión · UFC Brasil') : L(
                  l,
                  'Onde assistir no Brasil · UFC',
                  'Watch in Brazil · UFC',
                  'Diffusion au Brésil · UFC',
                  'Ver en Brasil · UFC',
                )}
              </a>
            )}
            <button aria-pressed={hidden} onClick={() => setHideSpoilers(!hidden)}>
              {L(l, 'Sem spoilers', 'Hide spoilers', 'Sans résultats', 'Sin spoilers')}
            </button>
            {event.starts_at && start > (checked?.getTime() ?? 0) && event.status === 'upcoming' && (
              <>
                <a download="vektor.ics" href={calendarLink(event.slug, event.name, event.starts_at)}>
                  {L(
                    l,
                    'Lembrete · 30 min antes',
                    'Reminder · 30 min before',
                    'Rappel · 30 min avant',
                    'Aviso · 30 min antes',
                  )}
                </a>
                <a
                  href={googleCalendarLink(event.slug, event.name, event.starts_at)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {L(
                    l,
                    'Google Agenda · 1 h',
                    'Google Calendar · 1 h',
                    'Google Agenda · 1 h',
                    'Google Calendar · 1 h',
                  )}
                </a>
              </>
            )}
            <Link to="/rankings">
              {L(
                l,
                'Rankings por categoria',
                'Division rankings',
                'Classements par catégorie',
                'Rankings por categoría',
              )}{' '}
              ↗
            </Link>
          </div>
          {!hidden && (
            <>
              <div className="night-score">
                <div>
                  <span>VEKTOR · {L(l, 'ACERTOS', 'CORRECT', 'RÉUSSITES', 'ACIERTOS')}</span>
                  <b>{event.picks_resolved ? event.picks_correct + ' / ' + event.picks_resolved : '—'}</b>
                </div>
                {pending.length > 0 && (
                  <div>
                    {pending.slice(0, 2).map((f, i) => (
                      <p key={i}>
                        <small>
                          {!i && running
                            ? L(
                                l,
                                'Aguardando resultado',
                                'Awaiting result',
                                'Résultat attendu',
                                'Esperando resultado',
                              )
                            : L(l, 'Ordem prevista', 'Expected order', 'Ordre prévu', 'Orden previsto') +
                              ' ' +
                              (i + 1)}
                        </small>
                        <strong>
                          {f.fighter_1} × {f.fighter_2}
                        </strong>
                      </p>
                    ))}
                  </div>
                )}
              </div>
              {pending.length > 0 && (
                <p className="text-sm text-[var(--muted)]">
                  {L(
                    l,
                    'Consulta a cada 2 minutos com a página visível. A ordem pode mudar. A fonte não confirma qual luta está em andamento.',
                    'Checks every 2 minutes while visible. Order may change. The feed does not identify the bout in progress.',
                    'Actualisation toutes les 2 minutes si la page est visible. Ordre indicatif, combat en cours non confirmé.',
                    'Consulta cada 2 minutos con la página visible. Orden estimado, sin confirmar la pelea en curso.',
                  )}
                </p>
              )}
            </>
          )}
          <ol>
            {fights.map((f, i) => {
              const pick = f.pick ?? pickFor(event.name, f.fighter_1, f.fighter_2)
              const outcome =
                f.outcome === 'pending'
                  ? '—'
                  : (f.winner ?? (f.outcome === 'draw' ? L(l, 'Empate', 'Draw', 'Nul', 'Empate') : 'NC'))
              const upset = f.pick?.correct === false && f.pick.confidence >= 0.7
              return (
                <li key={i} className="night-row">
                  <div>
                    <DivisionMark division={f.weight_class} lang={l} />
                    <small>
                      {String(i + 1).padStart(2, '0')} / {f.weight_class && getDivisionName(f.weight_class, l)}{' '}
                      {f.title_fight ? ' ◆ ' + L(l, 'Cinturão', 'Title', 'Titre', 'Título') : ''}
                    </small>
                    <strong>
                      {f.fighter_1} × {f.fighter_2}
                    </strong>
                  </div>
                  {!hidden && (
                    <>
                      <div>
                        <small>
                          Vektor{' '}
                          {pick && ('confidence' in pick ? pick.confidence : pick.probability) >= 0.7 && (
                            <b className="text-[var(--gold)]">
                              ◆ {L(l, 'Favorito', 'Favorite', 'Favori', 'Favorito')}
                            </b>
                          )}
                        </small>
                        {pick
                          ? pick.predicted_winner +
                            ' · ' +
                            formatProbability('confidence' in pick ? pick.confidence : pick.probability)
                          : '—'}
                      </div>
                      <div>
                        <small>{L(l, 'Resultado', 'Result', 'Résultat', 'Resultado')}</small>
                        {outcome} {f.method}{' '}
                        {upset && <b className="upset">{L(l, 'Zebra', 'Upset', 'Surprise', 'Sorpresa')}</b>}
                      </div>
                    </>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </details>
  )
}
