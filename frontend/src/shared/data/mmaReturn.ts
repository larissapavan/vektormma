const storageKey = 'vektor:membership-mma-return'

export function mmaPath(query: string) {
  const params = new URLSearchParams(query)
  const search = params.toString()
  return search ? `/mma?${search}` : '/mma'
}

export function mmaAccountPath(query: string) {
  return `/predictor?${new URLSearchParams({ membership: '1', returnMma: query })}#membership`
}

export function rememberMmaBillingReturn(query: string | null) {
  try {
    if (query === null) sessionStorage.removeItem(storageKey)
    else sessionStorage.setItem(storageKey, query)
  } catch { /* Storage may be disabled. */ }
}

export function savedMmaBillingReturn() {
  try { return sessionStorage.getItem(storageKey) } catch { return null }
}
