import {Install} from './Install'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { L } from '../../i18n/lang'
import { useTheme, type ThemeMode } from '../context/ThemeContext'
import { setHideSpoilers, useSpoilers } from '../hooks/useSpoilers'
import { ORG_LIST } from '../data/orgs'
import { useWatch } from '../data/watch'

export const homeKey = 'vektor:home-sections'
export function homeSettings(): string[] {
  try {
    const items = JSON.parse(localStorage.getItem(homeKey) || '[]')
    return Array.isArray(items) ? items : []
  } catch {
    return []
  }
}
export function Preferences() {
  const {
    i18n: { language: l },
  } = useTranslation()
  const { theme, setTheme } = useTheme()
  const { saved, toggle } = useWatch()
  const hidden = useSpoilers()
  const [off, set] = useState(homeSettings)
  return (
    <details className="ops">
      <summary>
        {L(l, 'Personalizar meu Vektor', 'Personalize Vektor', 'Personnaliser Vektor', 'Personalizar Vektor')}
      </summary>
      <div className="flex flex-wrap gap-2">
        {(['auto', 'light', 'dark'] as const).map((v: ThemeMode, i) => (
          <button key={v} className="ghost-action px-3" aria-pressed={theme === v} onClick={() => setTheme(v)}>
            {
              [
                L(l, 'Automático', 'Automatic', 'Automatique', 'Automático'),
                L(l, 'Claro', 'Light', 'Clair', 'Claro'),
                L(l, 'Escuro', 'Dark', 'Sombre', 'Oscuro'),
              ][i]
            }
          </button>
        ))}
      </div>
      <label>
        <input type="checkbox" checked={hidden} onChange={(e) => setHideSpoilers(e.target.checked)} />{' '}
        {L(l, 'Ocultar resultados', 'Hide results', 'Masquer les résultats', 'Ocultar resultados')}
      </label>
      <h3>{L(l, 'Página inicial', 'Home', 'Accueil', 'Inicio')}</h3>
      <div className="flex flex-wrap gap-x-5">
        {[
          ['quiz', 'Quiz'],
          ['week', L(l, 'Resumo', 'Summary', 'Résumé', 'Resumen')],
          ['spot', 'Vektor Rating'],
          ['news', L(l, 'Favoritos', 'Favorites', 'Favoris', 'Favoritos')],
        ].map(([k, label]) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={!off.includes(k)}
              onChange={() => {
                const next = off.includes(k) ? off.filter((v) => v !== k) : [...off, k]
                localStorage.setItem(homeKey, JSON.stringify(next))
                set(next)
              }}
            />{' '}
            {label}
          </label>
        ))}
      </div>
      <h3>
        {L(
          l,
          'Organizações favoritas',
          'Favorite promotions',
          'Organisations favorites',
          'Organizaciones favoritas',
        )}
      </h3>
      <div className="flex flex-wrap gap-2">
        {ORG_LIST.map((o) => (
          <button
            key={o.id}
            className="ghost-action px-3"
            aria-pressed={!!saved[o.id]}
            onClick={() => toggle(o.id)}
          >
            {o.shortName}
          </button>
        ))}
      </div>
      <Install l={l}/>
      <Link to="/mma?view=favorites">
        {L(
          l,
          'Gerenciar favoritos e atletas',
          'Manage favorites and athletes',
          'Gérer les favoris et athlètes',
          'Administrar favoritos y atletas',
        )}
      </Link>
    </details>
  )
}
