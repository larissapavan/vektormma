import { useEffect, useReducer, useState } from 'react'

import i18n from '../../i18n'
import { L } from '../../i18n/lang'
import { getEventPage } from '../services/api'
import type { EventPage as EventPageData } from '../types/api'

export function useEventPage(slug: string | null, allowRefresh = false) {
  const [revision, refresh] = useReducer((value: number) => value + 1, 0)
  const [state, setState] = useState<{
    slug: string | null; revision: number; event: EventPageData | null; error: string | null; refreshedAt: Date | null
  }>({ slug: null, revision: 0, event: null, error: null, refreshedAt: null })

  useEffect(() => {
    if (!slug) return
    let ignore = false
    getEventPage(slug, allowRefresh && revision > 0)
      .then((event) => {
        if (!ignore) setState({ slug, revision, event, error: null, refreshedAt: new Date() })
      })
      .catch((requestError) => {
        if (ignore) return
        console.error(requestError)
        setState((previous) => ({
          slug, revision,
          event: previous.slug === slug ? previous.event : null,
          refreshedAt: previous.slug === slug ? previous.refreshedAt : null,
          error: L(i18n.language, 'Não foi possível atualizar o evento.', 'Unable to refresh the event.', 'Impossible d’actualiser l’événement.', 'No se pudo actualizar el evento.'),
        }))
      })
    return () => { ignore = true }
  }, [slug, revision, allowRefresh])

  const event = state.slug === slug ? state.event : null
  useEffect(() => {
    if (!allowRefresh || !event || event.status === 'past') return
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, 120000)
    return () => window.clearInterval(interval)
  }, [allowRefresh, event, revision])

  return {
    event, error: state.slug === slug ? state.error : null,
    loading: Boolean(slug && state.slug !== slug),
    refreshedAt: state.slug === slug ? state.refreshedAt : null,
    refreshing: state.revision !== revision, refresh,
  }
}
