import { useEffect, useState } from 'react'

import i18n from '../../i18n'
import { L } from '../../i18n/lang'
import { getEventPage } from '../services/api'
import type { EventPage as EventPageData } from '../types/api'

export function useEventPage(slug: string | null) {
  const [state, setState] = useState<{ slug: string | null; event: EventPageData | null; error: string | null }>({ slug: null, event: null, error: null })

  useEffect(() => {
    if (!slug) return
    let ignore = false
    getEventPage(slug)
      .then((event) => {
        if (!ignore) setState({ slug, event, error: null })
      })
      .catch((requestError) => {
        if (ignore) return
        console.error(requestError)
        setState({
          slug,
          event: null,
          error: L(i18n.language, 'Não foi possível carregar o evento da API.', 'Unable to load the event from the API.', 'Impossible de charger l’événement depuis l’API.', 'No se pudo cargar el evento desde la API.'),
        })
      })
    return () => {
      ignore = true
    }
  }, [slug])

  // While another event loads, the one on screen is the previous address: show the loader instead.
  return { event: state.slug === slug ? state.event : null, error: state.error, loading: Boolean(slug && state.slug !== slug) }
}
