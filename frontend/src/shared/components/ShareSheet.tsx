import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { L } from '../../i18n/lang'

export function ShareSheet({ title, lines, label }: { label?: string; title: string; lines: string[] }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const [size, choose] = useState(0)
  const sizes = [
    [1080, 1350],
    [1080, 1920],
    [1600, 900],
    [1080, 1080],
  ]
  const [w, h] = sizes[size]
  const count = Math.max(5, Math.floor((h - 344) / 62))
  const pages = Math.ceil(lines.length / count)
  function download(page: number) {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const c = canvas.getContext('2d')
    if (!c) return
    c.fillStyle = '#171717'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#f14936'
    c.fillRect(60, 60, 13, 42)
    c.fillStyle = '#fff'
    c.font = 'italic 900 46px Arial'
    c.fillText('VEKTOR MMA', 90, 100)
    c.font = 'bold 56px Arial'
    c.fillText(title, 60, 200, w - 120)
    const rows = lines.slice(page * count, (page + 1) * count)
    rows.forEach((line, i) => {
      const y = 246 + i * ((h - 344) / rows.length)
      c.fillStyle = '#555'
      c.fillRect(60, y, w - 120, 2)
      c.fillStyle = '#fff'
      c.font = 'bold 34px Arial'
      c.fillText(line, 60, y + 44, w - 120)
    })
    c.font = 'bold 29px Arial'
    c.fillStyle = '#e1e1df'
    c.fillText('VEKTORMMA.COM', 60, h - 52)
    c.fillText(page + 1 + ' / ' + pages, w - 155, h - 52)
    const a = document.createElement('a')
    a.href = canvas.toDataURL('image/png')
    a.download = 'vektor-' + (page + 1) + '.png'
    a.click()
  }
  if (!lines.length) return null
  return (
    <details className="vektor-export">
      <summary>{label ?? L(l, 'Exportar imagem', 'Export image', 'Exporter une image', 'Exportar imagen')}</summary>
      <select
        className="soft-input"
        aria-label={L(l, 'Formato', 'Format', 'Format', 'Formato')}
        value={size}
        onChange={(e) => choose(Number(e.target.value))}
      >
        {['Instagram', 'Stories', 'X', 'WhatsApp'].map((name, i) => (
          <option key={name} value={i}>
            {name} · {sizes[i].join(' × ')}
          </option>
        ))}
      </select>
      {Array.from({ length: pages }, (_, i) => (
        <button key={i} type="button" className="ghost-action px-3" onClick={() => download(i)}>
          ↓ PNG · {i + 1}/{pages}
        </button>
      ))}
    </details>
  )
}
