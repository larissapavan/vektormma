import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark } from 'lucide-react'

import { L } from '../../i18n/lang'
import { getFollowedCards } from '../../shared/services/api'
import type { FollowedCard } from '../../shared/types/api'

export function FollowedCards({ lang }: { lang: string }) {
  const [cards, setCards] = useState<FollowedCard[]>([])

  useEffect(() => {
    let current = true
    const refresh = () => {
      void getFollowedCards().then(({ cards: updated }) => {
        if (current) setCards(updated)
      }).catch(() => { if (current) setCards([]) })
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      current = false
      window.removeEventListener('focus', refresh)
    }
  }, [])

  if (!cards.length) return null
  return (
    <section aria-labelledby="my-followed-cards" className="rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-4 sm:p-5">
      <h2 id="my-followed-cards" className="mb-2 flex items-center gap-2 text-2xl">
        <Bookmark className="h-5 w-5" aria-hidden="true" />
        {L(lang, 'Meus cards', 'My followed cards', 'Mes cartes suivies', 'Mis carteleras')}
      </h2>
      <ul className="divide-y divide-[var(--rule)]">
        {cards.map((card) => (
          <li key={card.slug}>
            <Link to={`/events/${card.slug}`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm hover:underline">
              <span className="font-semibold">{card.name}</span>
              <span className="text-[var(--muted)]">
                {card.status === 'past'
                  ? L(lang, 'Revisar resultados', 'Review results', 'Voir les résultats', 'Revisar resultados')
                  : card.changes
                    ? L(lang, `Lutas com mudanças · ${card.changes}`, `Fights with changes · ${card.changes}`, `Combats modifiés · ${card.changes}`, `Peleas con cambios · ${card.changes}`)
                    : card.status == null
                      ? L(lang, 'Card indisponível', 'Card unavailable', 'Carte indisponible', 'Cartelera no disponible')
                      : L(lang, 'Acompanhando', 'Following', 'Suivi', 'En seguimiento')}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
