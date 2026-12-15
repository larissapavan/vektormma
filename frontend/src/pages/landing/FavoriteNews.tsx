import { useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { eventDay } from '../../seo/athletes'
import { deviceFavorites } from '../../shared/data/mmaFavorites'
import { ORGS, type OrgId } from '../../shared/data/orgs'
import { expandFollows, useDirectory } from '../../shared/data/unified'
import { useUpdates, useWatch } from '../../shared/data/watch'
import { getSignedInMmaFavorites } from '../../shared/services/api'
import type { MmaLibraryItem, ResultEvent } from '../../shared/types/api'
import { favoriteNews } from './landingNews'

export function FavoriteNews({ results, today }: { results: ResultEvent[]; today: string }) {
  const { i18n: { language: lang } } = useTranslation()
  const { matched } = useWatch()
  const [account, setAccount] = useState<MmaLibraryItem[]>([])
  const favoriteFighters = [...deviceFavorites(), ...account].filter((item) => item.kind === 'fighter')
  const directory = useDirectory(favoriteFighters.length > 0)
  const saved = Object.fromEntries(favoriteFighters.map((item) => [`${item.org}|${item.name}`, '1']))
  const followed = { ...matched, ...expandFollows(saved, directory) }
  const updates = useUpdates(Object.keys(followed).length > 0)

  useEffect(() => {
    let active = true
    void getSignedInMmaFavorites()
      .then((items) => { if (active) setAccount(items) })
      .catch(() => { if (active) setAccount([]) })
    return () => { active = false }
  }, [])

  const news = favoriteNews(results, updates?.feed ?? [], Object.keys(followed), today)
  if (!news.length) return null

  return (
    <section aria-labelledby="favorite-news" className="space-y-2 rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-4">
      <h2 id="favorite-news" className="text-2xl">
        {L(lang, 'Novidades dos seus lutadores', 'Updates from your fighters', 'Actualités de vos combattants', 'Novedades de tus peleadores')}
      </h2>
      <ul className="divide-y divide-[var(--rule)]">
        {news.map((item) => (
          <li key={`${item.kind}:${item.org}:${item.date}:${item.event}`}>
            <Link to={item.path} className="flex min-h-11 items-center justify-between gap-3 py-2 hover:underline">
              <div>
                <span className="block text-sm text-[var(--muted)]">
                  {item.kind === 'result'
                    ? L(lang, 'Resultado publicado', 'Result published', 'Résultat publié', 'Resultado publicado')
                    : L(lang, 'Luta anunciada', 'Fight announced', 'Combat annoncé', 'Pelea anunciada')}
                  {' · '}{ORGS[item.org as OrgId]?.shortName ?? item.org}{' · '}
                  <time dateTime={item.date}>{eventDay(item.date, lang)}</time>
                </span>
                <strong>{item.fighters.join(' · ')}</strong>
                <span className="block text-sm">{item.event}</span>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
