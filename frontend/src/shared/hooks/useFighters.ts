import { useEffect, useState } from 'react'

import { getFighterPicker, getFighters } from '../services/api'
import i18n from '../../i18n'
import { L } from '../../i18n/lang'

function catalogCache<T>(request: () => Promise<T[]>) {
  let running: Promise<T[]> | null = null
  let loaded: T[] | null = null

  return {
    get loaded() { return loaded },
    load() {
      running ??= request().then(
        (data) => (loaded = data),
        (error) => {
          running = null
          throw error
        },
      )
      return running
    },
    reset() {
      running = null
      loaded = null
    },
  }
}

const full = catalogCache(getFighters)
const picker = catalogCache(() => getFighterPicker())

export function resetFightersCache() {
  full.reset()
  picker.reset()
}

function useCatalog<T>(catalog: ReturnType<typeof catalogCache<T>>, enabled: boolean) {
  const [fighters, setFighters] = useState<T[]>(catalog.loaded ?? [])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled || catalog.loaded) return
    let active = true
    catalog.load()
      .then((data) => active && setFighters(data))
      .catch(() => active && setError(L(i18n.language, 'Não foi possível carregar os lutadores da API.', 'Unable to load fighters from the API.', 'Impossible de charger les combattants depuis l’API.', 'No se pudieron cargar los peleadores desde la API.')))
    return () => {
      active = false
    }
  }, [catalog, enabled])

  return { fighters: catalog.loaded ?? fighters, loading: enabled && catalog.loaded === null && !error, error }
}

/** Pass false when the page does not need the UFC catalog. */
export function useFighters(enabled = true) {
  return useCatalog(full, enabled)
}

export function useFighterPicker(enabled = true) {
  return useCatalog(picker, enabled)
}
