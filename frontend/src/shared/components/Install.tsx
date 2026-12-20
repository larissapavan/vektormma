import { useState, useEffect } from 'react'
import { L } from '../../i18n/lang'
type Prompt = Event & { prompt: () => Promise<void> }
let ready: Prompt | undefined
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  ready = e as Prompt
  window.dispatchEvent(new Event('install-ready'))
})
window.addEventListener('appinstalled', () => {
  ready = undefined
  window.dispatchEvent(new Event('install-ready'))
})
export function Install({ l }: { l: string }) {
  const [prompt, set] = useState(ready)
  useEffect(() => {
    const sync = () => set(ready)
    window.addEventListener('install-ready', sync)
    return () => window.removeEventListener('install-ready', sync)
  }, [])
  if (window.matchMedia?.('(display-mode: standalone)').matches) return null
  const label = L(l, 'Instalar Vektor MMA', 'Install Vektor MMA', 'Installer Vektor MMA', 'Instalar Vektor MMA')
  if (prompt)
    return (
      <button
        className="primary-action px-4"
        onClick={async () => {
          ready = undefined
          set(undefined)
          await prompt.prompt()
        }}
      >
        {label}
      </button>
    )
  return (
    <details>
      <summary>{label}</summary>
      <small>
        {L(
          l,
          'No menu do navegador, selecione Instalar aplicativo ou Adicionar à tela inicial. No iPhone, use Compartilhar no Safari.',
          'Choose Install app or Add to Home Screen in the browser menu. On iPhone use Share in Safari.',
          'Dans le menu du navigateur, choisissez Installer ou Sur l’écran d’accueil. Sur iPhone, utilisez Partager dans Safari.',
          'Elige Instalar o Añadir a pantalla de inicio en el menú. En iPhone usa Compartir en Safari.',
        )}
      </small>
    </details>
  )
}
