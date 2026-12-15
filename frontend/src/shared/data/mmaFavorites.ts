import type { MmaLibraryItem } from '../types/api'

export const favoritesKey = 'vektor:mma-favorites'

export function deviceFavorites(): MmaLibraryItem[] {
  try {
    const value = JSON.parse(localStorage.getItem(favoritesKey) ?? '[]')
    return Array.isArray(value) ? value.filter((row) => row && ['event', 'fighter'].includes(row.kind) &&
      typeof row.id === 'string' && typeof row.name === 'string' && typeof row.org === 'string' &&
      typeof row.path === 'string' && /^\/(?!\/)/.test(row.path)) : []
  } catch {
    return []
  }
}
