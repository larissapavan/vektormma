import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, Radar } from 'lucide-react'

import { L, localeTag } from '../../i18n/lang'
import { useSpoilers } from '../../shared/hooks/useSpoilers'
import { formatProbability } from '../../shared/data/probability'
import { getCardFollow, getFollowedCards, setCardFollow } from '../../shared/services/api'
import type { CardFollowStatus, CardForecast, EventLink, EventPage, FollowedCardFight } from '../../shared/types/api'

const buttonClass = 'ghost-action inline-flex min-h-11 items-center gap-2 px-3 text-sm'
const linkClass = 'font-semibold underline underline-offset-4'

export function CardRadar({ event, lang }: { event: EventPage; lang: string }) {
  const [status, setStatus] = useState<CardFollowStatus | null>(null)
  const [cards, setCards] = useState<EventLink[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    let current = true
    void getCardFollow(event.slug).then(async (data) => {
      if (current) setStatus(data)
      if (data.premium) {
        const result = await getFollowedCards()
        if (current) setCards(result.cards)
      }
    }).catch(() => { if (current) setError(true) })
    return () => { current = false }
  }, [event.slug])

  async function update(action: 'follow' | 'remove' | 'refresh') {
    setBusy(true)
    setError(false)
    try {
      setStatus(await (action === 'refresh' ? getCardFollow(event.slug) : setCardFollow(event.slug, action === 'follow')))
      setCards((await getFollowedCards()).cards)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  const review = status?.review
  const pending = event.fights.filter((fight) => fight.outcome === 'pending')
  const scored = pending.flatMap((fight) => fight.pick ? [{ fight, pick: fight.pick }] : [])
    .sort((a, b) => a.pick.confidence - b.pick.confidence)
  const closest = scored[0]
  const strongest = scored.length > 1 ? scored[scored.length - 1] : undefined
  const limited = pending.filter((fight) => fight.pick?.snapshot?.data_confidence?.level === 'thin').length
  const missing = pending.length - scored.length
  const changed = review?.fights.filter((fight) => fight.change).length ?? 0
  const reviewing = Boolean(review && event.status !== 'upcoming')
  const canFollow = Boolean(status?.premium && event.status === 'upcoming' && pending.length > 0)
  if (!pending.length && !review && !cards.length && !error) return null

  return (
    <section aria-labelledby="card-radar" className="space-y-4 rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="card-radar" className="flex items-center gap-2 text-2xl">
          <Radar className="h-5 w-5" aria-hidden="true" />
          {reviewing ? L(lang, 'Revisão do card', 'Card review', 'Bilan de la carte', 'Revisión de la cartelera') : L(lang, 'Radar do card', 'Card radar', 'Radar de la carte', 'Radar de la cartelera')}
        </h2>
        {canFollow && !review ? (
          <button type="button" className={buttonClass} disabled={busy} onClick={() => void update('follow')}>
            <Bookmark className="h-4 w-4" aria-hidden="true" />
            {L(lang, 'Salvar e acompanhar card', 'Save and follow card', 'Enregistrer et suivre la carte', 'Guardar y seguir la cartelera')}
          </button>
        ) : null}
      </div>
      {pending.length > 0 && !reviewing ? (
        <dl className="grid gap-3 sm:grid-cols-3">
          {[closest, strongest].map((item, index) => item ? (
            <div key={index} className="border-t border-[var(--rule)] pt-2">
              <dt className="text-sm text-[var(--muted)]">
                {index === 0
                  ? L(lang, 'Mais equilibrada', 'Closest matchup', 'Combat le plus équilibré', 'Combate más parejo')
                  : L(lang, 'Maior favoritismo', 'Strongest favorite', 'Plus grand favori', 'Mayor favoritismo')}
              </dt>
              <dd className="font-semibold">
                <Link className={linkClass} to={`/predictor?${new URLSearchParams({ a: item.fight.fighter_1, b: item.fight.fighter_2, record: event.slug })}`}>
                  {item.fight.fighter_1} vs. {item.fight.fighter_2}
                </Link>
                <span className="block text-sm font-normal text-[var(--muted)]">{item.pick.predicted_winner} · {formatProbability(item.pick.confidence)}</span>
              </dd>
            </div>
          ) : null)}
          {limited > 0 || missing > 0 ? (
            <div className="border-t border-[var(--rule)] pt-2">
              <dt className="text-sm text-[var(--muted)]">{L(lang, 'Cobertura do modelo', 'Model coverage', 'Couverture du modèle', 'Cobertura del modelo')}</dt>
              {limited > 0 ? <dd>{L(lang, `${limited} com dados limitados`, `${limited} with limited data`, `${limited} avec peu de données`, `${limited} con datos limitados`)}</dd> : null}
              {missing > 0 ? <dd>{L(lang, `${missing} sem previsão registrada`, `${missing} without a saved forecast`, `${missing} sans prévision enregistrée`, `${missing} sin pronóstico guardado`)}</dd> : null}
            </div>
          ) : null}
        </dl>
      ) : null}
      {status && !status.premium && pending.length > 0 ? (
        <p className="text-sm text-[var(--muted)]">
          <Link className={linkClass} to={`/predictor?${new URLSearchParams({ membership: '1', returnEvent: event.slug })}`}>{L(lang, 'Entre para acompanhar com Premium', 'Sign in to follow with Premium', 'Connectez-vous pour suivre avec Premium', 'Inicia sesión para seguir con Premium')}</Link>
        </p>
      ) : null}
      {review ? (
        <details open={reviewing || changed > 0 ? true : undefined}>
          <summary className="cursor-pointer py-2 font-semibold">
            {L(lang, 'Análise salva', 'Saved analysis', 'Analyse enregistrée', 'Análisis guardado')} ·{' '}
            <time dateTime={review.saved_at}>{new Date(review.saved_at).toLocaleDateString(localeTag(lang))}</time>
            {changed ? ` · ${L(lang, `${changed} com mudanças`, `${changed} with changes`, `${changed} avec changements`, `${changed} con cambios`)}` : ''}
          </summary>
          <ul className="divide-y divide-[var(--rule)] text-sm">
            {review.fights.map((fight) => <SavedFight key={`${fight.fighter_1}|${fight.fighter_2}`} fight={fight} lang={lang} />)}
          </ul>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={buttonClass} disabled={busy} onClick={() => void update('refresh')}>
              {L(lang, 'Atualizar mudanças', 'Refresh changes', 'Actualiser les changements', 'Actualizar cambios')}
            </button>
            <button type="button" className={buttonClass} disabled={busy} onClick={() => {
              if (window.confirm(L(lang, 'Remover o acompanhamento e a previsão salva deste card?', 'Remove the follow and saved forecast for this card?', 'Supprimer le suivi et la prévision enregistrée de cette carte ?', '¿Eliminar el seguimiento y el pronóstico guardado de esta cartelera?'))) void update('remove')
            }}>
              {L(lang, 'Deixar de acompanhar', 'Unfollow card', 'Ne plus suivre', 'Dejar de seguir')}
            </button>
          </div>
        </details>
      ) : null}
      {cards.some((card) => card.slug !== event.slug) ? (
        <details className="border-t border-[var(--rule)] pt-2 text-sm">
          <summary className="cursor-pointer py-2 font-semibold">{L(lang, 'Meus cards', 'My followed cards', 'Mes cartes suivies', 'Mis carteleras')}</summary>
          <ul className="space-y-2 pb-2">
            {cards.filter((card) => card.slug !== event.slug).map((card) => <li key={card.slug}><Link className={linkClass} to={`/events/${card.slug}`}>{card.name}</Link></li>)}
          </ul>
        </details>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm">
          {L(lang, 'Não foi possível carregar o acompanhamento.', 'Could not load card tracking.', 'Impossible de charger le suivi.', 'No se pudo cargar el seguimiento.')}{' '}
          <button type="button" className={linkClass} disabled={busy} onClick={() => void update('refresh')}>{L(lang, 'Tentar novamente', 'Try again', 'Réessayer', 'Reintentar')}</button>
        </p>
      ) : null}
    </section>
  )
}

function SavedFight({ fight, lang }: { fight: FollowedCardFight; lang: string }) {
  const hideSpoilers = useSpoilers()
  const [revealed, setRevealed] = useState(false)
  const labels = {
    added: L(lang, 'Adicionada ao card', 'Added to the card', 'Ajouté à la carte', 'Añadida a la cartelera'),
    removed: L(lang, 'Saiu do card', 'Removed from the card', 'Retiré de la carte', 'Retirada de la cartelera'),
    cancelled: L(lang, 'Cancelamento registrado', 'Recorded cancellation', 'Annulation enregistrée', 'Cancelación registrada'),
    prediction: L(lang, 'Previsão atualizada', 'Forecast updated', 'Prévision mise à jour', 'Pronóstico actualizado'),
  }
  const reason = {
    injury: L(lang, 'Lesão', 'Injury', 'Blessure', 'Lesión'),
    missed_weight: L(lang, 'Peso acima do limite', 'Missed weight', 'Poids dépassé', 'Exceso de peso'),
    travel_restrictions: L(lang, 'Restrição de viagem', 'Travel restrictions', 'Restrictions de voyage', 'Restricciones de viaje'),
    event_cancelled: L(lang, 'Evento cancelado', 'Event cancelled', 'Événement annulé', 'Evento cancelado'),
  }[fight.reason ?? '']
  const official = fight.winner ?? (fight.outcome === 'draw'
    ? L(lang, 'Empate', 'Draw', 'Match nul', 'Empate')
    : fight.outcome === 'no_contest' ? L(lang, 'Sem resultado', 'No contest', 'Sans décision', 'Sin resultado') : null)
  const forecast = (pick: CardForecast | null) => pick
    ? `${pick.winner} · ${formatProbability(pick.probability)}`
    : L(lang, 'Sem previsão', 'No forecast', 'Sans prévision', 'Sin pronóstico')

  return (
    <li className="py-2.5">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <strong>{fight.fighter_1} vs. {fight.fighter_2}</strong>
        {fight.change ? <span className="text-[var(--muted)]">{labels[fight.change]}{reason ? ` · ${reason}` : ''}</span> : null}
      </div>
      {fight.replaces ? (
        <p className="text-[var(--muted)]">
          {L(lang, 'Confronto anterior', 'Previous matchup', 'Combat précédent', 'Combate anterior')} · {fight.replaces.fighter_1} vs. {fight.replaces.fighter_2}
        </p>
      ) : null}
      <dl className="mt-1 grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {fight.change !== 'added' ? <div>
          <dt className="text-[var(--muted)]">{L(lang, 'Previsão original', 'Original forecast', 'Prévision initiale', 'Pronóstico original')}</dt>
          <dd>{forecast(fight.prediction)}</dd>
        </div> : null}
        {official ? <div>
          <dt className="text-[var(--muted)]">{L(lang, 'Resultado oficial', 'Official result', 'Résultat officiel', 'Resultado oficial')}</dt>
          <dd>{hideSpoilers && !revealed ? (
            <button type="button" className={linkClass} onClick={() => setRevealed(true)}>
              {L(lang, 'Revelar resultado', 'Reveal result', 'Révéler le résultat', 'Revelar resultado')}
            </button>
          ) : official}</dd>
        </div> : fight.change === 'prediction' || fight.change === 'added' ? <div>
          <dt className="text-[var(--muted)]">{L(lang, 'Previsão atual', 'Current forecast', 'Prévision actuelle', 'Pronóstico actual')}</dt>
          <dd>{forecast(fight.current_prediction)}</dd>
        </div> : null}
      </dl>
    </li>
  )
}
