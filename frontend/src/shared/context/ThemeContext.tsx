import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type ThemeMode = 'dark' | 'light' | 'auto'
const THEME_STORAGE_KEY = 'ufc-predictor:theme-v2'

interface ThemeContextValue {
  theme: ThemeMode
  isLight: boolean
  toggleTheme: () => void
  setTheme: (theme: ThemeMode) => void
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined)

function readThemePreference(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    return stored === 'auto' || stored === 'light' ? stored : 'dark'
  } catch {
    return 'dark'
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => readThemePreference())

  const [prefersLight, setLight] = useState(
    () => window.matchMedia?.('(prefers-color-scheme: light)').matches ?? false,
  )
  const resolved = theme === 'auto' ? (prefersLight ? 'light' : 'dark') : theme
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: light)')
    const sync = () => setLight(query.matches)
    query?.addEventListener?.('change', sync)
    return () => query?.removeEventListener?.('change', sync)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = resolved
    if (resolved === 'dark') {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // ignore
    }
  }, [theme, resolved])

  const toggleTheme = () => {
    setThemeState(resolved === 'dark' ? 'light' : 'dark')
  }

  const setTheme = (mode: ThemeMode) => {
    setThemeState(mode)
  }

  return (
    <ThemeContext.Provider value={{ theme, isLight: resolved === 'light', toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) {
    const isLight = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light'
    return {
      theme: isLight ? 'light' : 'dark',
      isLight,
      toggleTheme: () => {},
      setTheme: () => {},
    }
  }
  return context
}
