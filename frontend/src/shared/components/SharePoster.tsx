import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, Share2 } from 'lucide-react'
import { L } from '../../i18n/lang'
import { athleteSlug } from '../../seo/athletes'
import { usePhotoCredit } from '../hooks/usePhotoCredit'
import { formatProbabilityPair } from '../data/probability'
import type { FighterProfile as Profile } from '../types/api'
declare const __PORTRAIT_FILES__: Record<string, string>
const sizes = [
  ['Stories', 1080, 1920],
  ['Instagram', 1080, 1350],
  ['X', 1600, 900],
] as const
const photo = (name: string) =>
  '/fighter-photos/' + (__PORTRAIT_FILES__[athleteSlug(name)] || athleteSlug(name) + '.webp')
async function image(url: string) {
  const img = new Image()
  img.src = url
  try {
    await img.decode()
    return img
  } catch {
    return null
  }
}
async function draw(a: Profile, b: Profile, p: number, size: number, lang: string, credits: string) {
  const [, w, h] = sizes[size]
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')!
  const [left, right, mark] = await Promise.all([
    image(photo(a.name)),
    image(photo(b.name)),
    image('/vektor-dark.svg'),
    document.fonts.load('900 80px "Big Shoulders Display"'),
    document.fonts.load('700 28px "Hanken Grotesk"'),
  ])
  const wide = w > h
  const top = size === 0 ? 230 : 0
  const height = h - top * 2
  const y = (ratio: number) => top + height * ratio
  c.fillStyle = '#191918'
  c.fillRect(0, 0, w, h)
  function text(content: string, x: number, at: number, px: number, color = '#fff', max = w * 0.43, body = false) {
    c.font = body
      ? '700 ' + px + 'px "Hanken Grotesk", sans-serif'
      : '900 ' + px + 'px "Big Shoulders Display", sans-serif'
    c.fillStyle = color
    c.textAlign = 'center'
    c.fillText(content, x, at, max)
  }
  const labels = formatProbabilityPair(p, 1 - p)
  ;[a, b].forEach((f, i) => {
    const x = w * (i ? 0.75 : 0.25)
    const g = c.createLinearGradient(0, y(0.1), 0, y(0.54))
    g.addColorStop(0, '#191918')
    g.addColorStop(1, i ? '#1c417f' : '#792935')
    c.fillStyle = g
    c.fillRect((i * w) / 2, y(0.1), w / 2, height * 0.44)
    const img = i ? right : left
    if (img) {
      const scale = Math.min((w * 0.44) / img.width, (height * 0.41) / img.height)
      c.drawImage(
        img,
        x - (img.width * scale) / 2,
        y(0.54) - img.height * scale,
        img.width * scale,
        img.height * scale,
      )
    } else
      text(
        f.name
          .split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 3),
        x,
        y(0.42),
        130,
      )
    text(f.name.toUpperCase(), x, y(0.607), wide ? 62 : 70)
    text(labels[i], x, y(0.732), wide ? 94 : 135, i ? '#8cb4ff' : '#ff9088')
    const record =
      f.wins != null && f.losses != null ? [f.wins, f.losses, f.draws].filter((n) => n != null).join('–') : '—'
    text(record, x, y(0.844), 36, '#edf2fa', w * 0.29, true)
    text(f.reach_cm ? Math.round(f.reach_cm) + ' cm' : '—', x, y(0.907), 33, '#edf2fa', w * 0.29, true)
  })
  if (mark) c.drawImage(mark, w / 2 - 184, y(0.054) - 22, 368, 44)
  else text('VEKTOR MMA', w / 2, y(0.078), 54)
  text('VS', w / 2, y(0.4), 64, '#ff7664')
  text(L(lang, 'PREVISÃO', 'FORECAST', 'PRONOSTIC', 'PRONÓSTICO'), w / 2, y(0.7), 24, '#bfcadb', w * 0.2, true)
  c.fillStyle = '#477cf0'
  c.fillRect(w * 0.06, y(0.76), w * 0.88, 9)
  c.fillStyle = '#e0444b'
  c.fillRect(w * 0.06, y(0.76), w * 0.88 * p, 9)
  text(L(lang, 'Cartel', 'Record', 'Palmarès', 'Récord'), w / 2, y(0.84), 26, '#aebaca', w * 0.27, true)
  text(L(lang, 'Envergadura', 'Reach', 'Allonge', 'Alcance'), w / 2, y(0.905), 26, '#aebaca', w * 0.27, true)
  text('vektormma.com' + (credits ? '   ·   ' + credits : ''), w / 2, y(0.978), 23, '#aebaca', w * 0.9, true)
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject()), 'image/png'),
  )
}
export function SharePoster({ a, b, p }: { a: Profile; b: Profile; p: number }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const [open, toggle] = useState(false)
  const [size, choose] = useState(1)
  const [failed, fail] = useState(false)
  const [url, setUrl] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const ca = usePhotoCredit(open ? photo(a.name) : null)
  const cb = usePhotoCredit(open ? photo(b.name) : null)
  const credits = [...new Set([ca, cb].filter(Boolean))].join(' / ')
  useEffect(() => {
    if (!open) return
    let disposed = false,
      src = ''
    draw(a, b, p, size, l, credits)
      .then((blob) => {
        if (disposed) return
        setFile(new File([blob], 'vektor-' + sizes[size][0] + '.png', { type: 'image/png' }))
        src = URL.createObjectURL(blob)
        setUrl(src)
      })
      .catch(() => {
        if (!disposed) fail(true)
      })
    return () => {
      disposed = true
      URL.revokeObjectURL(src)
    }
  }, [a, b, p, size, l, open, credits])
  return (
    <details
      className="arena"
      onToggle={(e) => {
        toggle(e.currentTarget.open)
        setUrl('')
        fail(false)
      }}
    >
      <summary>
        <Share2 className="inline size-4" />{' '}
        {L(
          l,
          'Criar imagem do confronto',
          'Create matchup graphic',
          'Créer le visuel du combat',
          'Crear imagen de la pelea',
        )}
      </summary>
      {open && (
        <div className="space-y-3">
          <div className="arena-tools">
            {sizes.map(([title, w, h], i) => (
              <button
                key={title}
                aria-pressed={i === size}
                onClick={() => {
                  if (size !== i) {
                    choose(i)
                    setUrl('')
                    fail(false)
                  }
                }}
              >
                {title} · {w}×{h}
              </button>
            ))}
          </div>
          {url ? (
            <>
              <img className="mx-auto max-h-[55vh]" src={url} alt={a.name + ' × ' + b.name} />
              <div className="arena-tools">
                <a download={'vektor-' + sizes[size][0] + '.png'} href={url}>
                  <Download size={16} />
                  PNG
                </a>
                {file && navigator.canShare?.({ files: [file] }) && (
                  <button
                    onClick={async () => {
                      try {
                        if (file) await navigator.share({ files: [file] })
                      } catch (e) {
                        if ((e as Error).name !== 'AbortError') fail(true)
                      }
                    }}
                  >
                    {L(l, 'Compartilhar', 'Share', 'Partager', 'Compartir')}
                  </button>
                )}
              </div>
            </>
          ) : (
            !failed && <p>…</p>
          )}
          {failed && (
            <p role="alert">
              {L(
                l,
                'Imagem indisponível. Tente novamente.',
                'Image unavailable. Try again.',
                'Image indisponible. Réessayez.',
                'Imagen no disponible. Inténtalo de nuevo.',
              )}
            </p>
          )}
        </div>
      )}
    </details>
  )
}
