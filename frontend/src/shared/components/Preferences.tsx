import { Check, ChevronDown, Monitor, Moon, SlidersHorizontal, Sun } from 'lucide-react'
import './preferences.css'
import { Install } from './Install'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { L } from '../../i18n/lang'
import { useTheme, type ThemeMode } from '../context/ThemeContext'
import { setHideSpoilers, useSpoilers } from '../hooks/useSpoilers'
import { ORG_LIST } from '../data/orgs'
import { useWatch } from '../data/watch'

const themeIcons = { auto: Monitor, light: Sun, dark: Moon }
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
    <details className="preferences">
      <summary>
        <SlidersHorizontal size={18} aria-hidden />
        {L(l, 'Personalizar meu Vektor', 'Personalize Vektor', 'Personnaliser Vektor', 'Personalizar Vektor')}
        <ChevronDown size={18} aria-hidden />
      </summary>
      <div className="pref-grid">
        <section>
          <h3>{L(l, 'Aparência', 'Appearance', 'Apparence', 'Apariencia')}</h3>
          <div className="pref-theme">
            {(['auto', 'light', 'dark'] as const).map((v: ThemeMode, i) => {
              const Icon = themeIcons[v]
              return (
                <button key={v} aria-pressed={theme === v} onClick={() => setTheme(v)}>
                  <Icon size={16} aria-hidden />
                  {
                    [
                      L(l, 'Automático', 'Automatic', 'Automatique', 'Automático'),
                      L(l, 'Claro', 'Light', 'Clair', 'Claro'),
                      L(l, 'Escuro', 'Dark', 'Sombre', 'Oscuro'),
                    ][i]
                  }
                </button>
              )
            })}
          </div>
          <label className="pref-spoilers">
            <input type="checkbox" checked={hidden} onChange={(e) => setHideSpoilers(e.target.checked)} />{' '}
            {L(l, 'Ocultar resultados', 'Hide results', 'Masquer les résultats', 'Ocultar resultados')}
          </label>
        </section>
        <section>
          <h3>{L(l, 'Página inicial', 'Home', 'Accueil', 'Inicio')}</h3>
          <div className="pref-home">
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
        </section>
      </div>
      <section>
        <h3>
          {L(
            l,
            'Organizações favoritas',
            'Favorite promotions',
            'Organisations favorites',
            'Organizaciones favoritas',
          )}
        </h3>
        <div className="pref-orgs">
          {ORG_LIST.map((o) => (
            <button
              key={o.id}

              aria-pressed={!!saved[o.id]}
              onClick={() => toggle(o.id)}
            >
              <Check size={15} aria-hidden /> {o.shortName}
            </button>
          ))}
        </div>
      </section>
      <footer>
        <Install l={l} />
        <Link to="/mma?view=favorites">
          {L(
            l,
            'Gerenciar favoritos e atletas',
            'Manage favorites and athletes',
            'Gérer les favoris et athlètes',
            'Administrar favoritos y atletas',
          )}
        </Link>
      </footer>
    </details>
  )
}
