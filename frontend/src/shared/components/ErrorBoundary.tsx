import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

import { L } from '../../i18n/lang'
import { LANGUAGE_STORAGE_KEY } from '../../i18n'
import { isChunkError, reloadOnce, reportError } from '../services/errorReporter'

interface ErrorBoundaryProps {
  children: ReactNode
  /** When it changes (the visitor went to another page), the error is left behind. */
  resetKey?: string
}

interface ErrorBoundaryState {
  error: Error | null
}

function chosenLanguage(): string {
  try {
    return localStorage.getItem(LANGUAGE_STORAGE_KEY) || navigator.language
  } catch {
    return navigator.language // storage is blocked: the page that says something went wrong must not break too
  }
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error:', error, info.componentStack)
    // The site was updated while this page was open: its parts are gone, and the new version is one reload away.
    if (isChunkError(error) && reloadOnce()) return
    reportError(isChunkError(error) ? 'chunk' : 'render', error, info.componentStack ?? '')
  }

  componentDidUpdate(previous: ErrorBoundaryProps) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    if (this.state.error) {
      const language = chosenLanguage()
      return (
        <div className="flex min-h-[60vh] items-center justify-center px-3 py-8">
          <div className="error-sheet surface-card w-full max-w-md rounded-sm p-5 text-center">
            <div className="mx-auto inline-flex rounded-sm bg-[var(--panel)] p-3 text-[var(--ink)]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="mt-3 text-2xl font-bold text-[var(--ink)]">
              {L(language, 'Algo deu errado', 'Something went wrong', 'Un problème est survenu', 'Algo salió mal')}
            </h1>
            <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">
              {L(
                language,
                'Um erro inesperado interrompeu esta página. Recarregar geralmente resolve.',
                'An unexpected error interrupted this page. Reloading usually fixes it.',
                'Une erreur inattendue a interrompu cette page. Recharger règle en général le problème.',
                'Un error inesperado interrumpió esta página. Recargar suele solucionarlo.',
              )}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="primary-action mx-auto mt-4 inline-flex items-center justify-center gap-2 rounded-sm px-4 py-2.5 text-xs font-semibold text-white"
            >
              <RotateCcw className="h-4 w-4" />
              {L(language, 'Recarregar página', 'Reload page', 'Recharger la page', 'Recargar la página')}
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
