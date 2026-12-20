import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { L } from '../i18n/lang'
import { apiBaseURL } from '../shared/services/apiBase'
import { ORG_LIST } from '../shared/data/orgs'

type Row = [string, string, boolean, string]
type RecordLine = { name: string; wins: number; total: number; recent: Row[]; meetings: Row[] }
type Book = {
  event: string
  org: string
  day: string
  weight: string
  sport: string
  winner: string
  method: string
  round: string
  time: string
  fighters: RecordLine[]
}

function Share({ lines, l }: { lines: string[]; l: string }) {
  const [error, set] = useState(false)
  async function publish() {
    try {
      const canvas = document.createElement('canvas')
      canvas.width = 1080
      canvas.height = 1080
      const c = canvas.getContext('2d')!
      c.fillStyle = '#191918'
      c.fillRect(0, 0, 1080, 1080)
      c.fillStyle = '#ff7664'
      c.fillRect(68, 76, 8, 52)
      c.font = 'bold 42px sans-serif'
      const signature = new Image()
      signature.src = '/vektor-dark.svg'
      await signature.decode()
      c.drawImage(signature, 105, 77, 356, 43)
      lines.forEach((line, i) => {
        c.font = i === 1 || i === 3 ? 'bold 76px sans-serif' : '36px sans-serif'
        c.fillStyle = i === 1 || i === 3 ? '#ffffff' : '#dad9d4'
        c.fillText(line, 68, [230, 380, 451, 641, 712, 850][i], 940)
      })
      c.fillStyle = '#ff7664'
      c.fillRect(68, 926, 944, 2)
      c.fillText('vektormma.com', 68, 1000)
      const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((x) => (x ? ok(x) : fail())))
      const file = new File([blob], 'vektor-mma.png', { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] })
        return
      }
      const a = document.createElement('a')
      a.href = URL.createObjectURL(file)
      a.download = file.name
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) set(true)
    }
  }
  return (
    <button className="primary-action px-4" onClick={publish}>
      {error
        ? L(l, 'Tentar novamente', 'Retry', 'Réessayer', 'Reintentar')
        : L(l, 'Compartilhar imagem', 'Share image', 'Partager l’image', 'Compartir imagen')}
    </button>
  )
}

export default function Bout() {
  const [params] = useSearchParams()
  const {
    i18n: { language: l },
  } = useTranslation()
  const [data, set] = useState<{ key: string; book: Book | null }>()
  const key = new URLSearchParams(
    ['org', 'event', 'day', 'a', 'b'].map((k) => [k, params.get(k) || '']),
  ).toString()
  useEffect(() => {
    const c = new AbortController()
    fetch(apiBaseURL + '/bout-book?' + key, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((book) => set({ key, book }))
      .catch(() => {
        if (!c.signal.aborted) set({ key, book: null })
      })
    return () => c.abort()
  }, [key])
  const book = data?.key === key ? data.book : undefined
  const org = ORG_LIST.find((x) => x.id === book?.org)
  const title = book?.fighters.map((f) => f.name).join(' × ')
  useEffect(() => {
    if (book === null) {
      const robots = document.createElement('meta')
      robots.name = 'robots'
      robots.content = 'noindex'
      document.head.append(robots)
      return () => robots.remove()
    }
    if (!book) return
    document.title = title + ' · ' + book.event + ' | Vektor MMA'
    for (const prop of ['meta[property="og:title"]', 'meta[name="twitter:title"]'])
      document.querySelector(prop)?.setAttribute('content', document.title)
    const tag = document.createElement('script')
    tag.type = 'application/ld+json'
    tag.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'SportsEvent',
      name: title,
      sport: book.sport,
      startDate: book.day,
      superEvent: { '@type': 'SportsEvent', name: book.event },
      competitor: book.fighters.map((f) => ({ '@type': 'Person', name: f.name })),
    })
    document.head.append(tag)
    return () => tag.remove()
  }, [book, key, title])
  if (!book)
    return (
      <p role="status">
        {book === undefined
          ? '…'
          : L(l, 'Luta indisponível', 'Bout unavailable', 'Combat indisponible', 'Pelea no disponible')}
      </p>
    )
  const legend = L(
    l,
    'Vitórias / lutas decididas antes deste evento',
    'Wins / decided bouts before this event',
    'Victoires / combats décisifs avant cet événement',
    'Victorias / peleas decididas antes del evento',
  )
  const note = [org?.shortName, book.sport, book.weight].filter(Boolean).join(' · ')
  function history(list: Row[]) {
    return list.map(([date, name, won, method], i) => (
      <p key={i}>
        <small>
          {date} · {method}
        </small>
        <b>{won ? L(l, 'V', 'W', 'V', 'V') : L(l, 'D', 'L', 'D', 'D')}</b> · {name}
      </p>
    ))
  }
  return (
    <article className="ops sheet">
      <small>
        {note} · {book.day}
      </small>
      <h1 className="font-display text-4xl md:text-6xl">{title}</h1>
      <Link to={(org?.basePath || '') + '/events?q=' + encodeURIComponent(book.event)}>{book.event}</Link>
      {book.method && (
        <p>{[book.winner, book.method, book.round && 'R' + book.round, book.time].filter(Boolean).join(' · ')}</p>
      )}
      <small>
        {legend} · {org?.shortName} / {book.sport}
      </small>
      <div className="grid grid-cols-2 gap-4">
        {book.fighters.map((f) => (
          <section key={f.name}>
            <h2>{f.name}</h2>
            <strong className="font-display text-4xl">{f.total ? f.wins + ' / ' + f.total : '—'}</strong>
            {history(f.recent)}
          </section>
        ))}
      </div>
      {!!book.fighters[0].meetings.length && (
        <section>
          <h2>{L(l, 'Confrontos anteriores', 'Prior meetings', 'Duels précédents', 'Encuentros anteriores')}</h2>
          {history(book.fighters[0].meetings)}
        </section>
      )}
      <Share
        l={l}
        lines={[
          book.day + ' · ' + book.event,
          ...book.fighters.flatMap((f) => [f.name, f.total ? f.wins + ' / ' + f.total + '   ·   ' + note : '—']),
          legend,
        ]}
      />
    </article>
  )
}
