import { useEffect, useState } from 'react'

import i18n from '../../i18n'
import { L } from '../../i18n/lang'
import { getRecentResults } from '../services/api'
import type { RecentResults } from '../types/api'

/** The results of the last `days` days, from every organization. Changing `days` loads again. */
export function useRecentResults(days: number, refreshWhileVisible = false, interval = 120000, includePublished = true) {
  const [checked,stamp]=useState<Date>()
  const [data, setData] = useState<RecentResults | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let ignore = false
    let requesting = false
    const load = () => {
      if (requesting) return
      requesting = true
      void getRecentResults(days, includePublished)
        .then((result) => {
          if (ignore) return
          stamp(new Date())
          setData(result)
          setError(null)
        })
        .catch((requestError) => {
          if (ignore) return
          console.error(requestError)
          setError(L(i18n.language, 'Não foi possível carregar os resultados recentes da API.', 'Unable to load the recent results from the API.', 'Impossible de charger les résultats récents depuis l’API.', 'No se pudieron cargar los resultados recientes desde la API.'))
        })
        .finally(() => {
          requesting = false
          if (!ignore) setLoading(false)
        })
    }
    const refresh = () => {
      if (document.visibilityState === 'visible') load()
    }
    setLoading(true)
    load()
    const timer = refreshWhileVisible ? window.setInterval(refresh, interval) : undefined
    if (refreshWhileVisible) document.addEventListener('visibilitychange', refresh)
    return () => {
      ignore = true
      if (timer !== undefined) window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [days, refreshWhileVisible, interval, includePublished])

  return { data, loading, error, checked }
}
