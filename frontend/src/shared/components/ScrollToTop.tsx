import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

const positions = new Map<string, number>()

/** A new page opens at the top, or at the section its address names (/#organizations-grid). */
export function ScrollToTop() {
  const { pathname, hash, key } = useLocation()
  const previousPage = useRef<string | null>(null)
  const action = useNavigationType()
  useEffect(() => {
    const previous = history.scrollRestoration
    history.scrollRestoration = 'manual'
    const save = () => {
      positions.set(key, window.scrollY)
      if (positions.size > 50) positions.delete(positions.keys().next().value!)
    }
    window.addEventListener('scroll', save, { passive: true })
    return () => {
      history.scrollRestoration = previous
      window.removeEventListener('scroll', save)
    }
  }, [key])

  useEffect(() => {
    const samePage = previousPage.current === pathname
    previousPage.current = pathname
    const y = action === 'POP' ? positions.get(key) : undefined
    if (y !== undefined && typeof ResizeObserver !== 'undefined') {
      const restore = () => {
        if (document.documentElement.scrollHeight - window.innerHeight < y) return
        window.scrollTo({ top: y, behavior: 'instant' })
        stop()
      }
      const watcher = new ResizeObserver(restore)
      const timer = setTimeout(stop, 5000)
      function stop() {
        clearTimeout(timer)
        watcher.disconnect()
        window.removeEventListener('wheel', stop)
        window.removeEventListener('touchstart', stop)
      }
      window.addEventListener('wheel', stop)
      window.addEventListener('touchstart', stop)
      watcher.observe(document.body)
      restore()
      return stop
    }
    if (samePage && !hash && action !== 'POP') return
    if (hash) {
      let id = hash.slice(1)
      try {
        id = decodeURIComponent(id)
      } catch {
        /* literal fragment */
      }
      // The page may still be loading or fading in (lazy route, data, page transition): keep placing the section at the
      // top for up to about a second and a half, until two checks in a row find it there. Timers, not animation frames:
      // those stop in a tab that is in the background.
      let timer = 0
      let tries = 0
      let settled = 0
      const find = () => {
        const target = document.getElementById(id)
        if (target) {
          const offset = parseFloat(getComputedStyle(target).scrollMarginTop) || 0
          const top = target.getBoundingClientRect().top
          if (Math.abs(top - offset) <= 2) settled += 1
          else {
            settled = 0
            // Instant: the page sets scroll-behavior: smooth, and a smooth scroll restarted every check never arrives.
            target.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior })
          }
        }
        if (settled < 2 && ++tries < 30) timer = window.setTimeout(find, 50)
      }
      window.scrollTo(0, 0)
      timer = window.setTimeout(find, 0)
      return () => window.clearTimeout(timer)
    }
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
    } catch {
      window.scrollTo(0, 0)
    }
  }, [pathname, hash, action, key])

  return null
}
