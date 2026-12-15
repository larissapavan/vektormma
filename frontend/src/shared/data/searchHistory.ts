const key = 'vektor:recent-searches'
export function recentQueries(): string[] {
  try {
    const entries = JSON.parse(sessionStorage.getItem(key) ?? '[]')
    return entries.filter((x: unknown) => typeof x === 'string' && x.length <= 100).slice(0, 5)
  } catch {
    return []
  }
}
export function rememberQuery(query: string) {
  const clean = query.trim().slice(0, 100)
  if (clean.length < 2) return
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify(
        [clean, ...recentQueries().filter((v) => v.toLowerCase() !== clean.toLowerCase())].slice(0, 5),
      ),
    )
  } catch {
    /* Optional storage. */
  }
}
export function clearQueries() {
  try {
    sessionStorage.removeItem(key)
  } catch {
    /* Optional storage. */
  }
}

// One insertion, deletion, substitution or adjacent transposition.
export function nearWord(a: string, b: string) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length !== b.length)
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  )
}
