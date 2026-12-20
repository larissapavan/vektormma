// Check the actual published artifacts, including alternates that would silently fall back to the SPA.
import { readFileSync, existsSync } from 'node:fs'
import { resolve, sep } from 'node:path'

const root = resolve('dist')
const origin = 'https://www.vektormma.com'
const links = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
const pages = new Set(links)
const bad = new Set()
if (!pages.size || pages.size !== links.length) throw Error('Empty sitemap or duplicate pages')
for (const link of pages) {
  const url = new URL(link)
  const file = resolve(root, '.' + decodeURIComponent(url.pathname), 'index.html')
  if (url.origin !== origin || !file.startsWith(root + sep) || !existsSync(file)) {
    bad.add('Missing page: ' + link)
    continue
  }
  const html = readFileSync(file, 'utf8')
  if (!html.includes('rel="canonical" href="' + link + '"')) bad.add('Canonical: ' + link)
  const alternates = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)]
  if (new Set(alternates.map((m) => m[1])).size !== 5) bad.add('Languages: ' + link)
  for (const [, , href] of alternates) if (!pages.has(href)) bad.add('Alternate: ' + href)
  const image = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1]
  if (html.match(/property="og:locale:alternate"/g)?.length !== 3) bad.add('Locales: ' + link)
  if (!html.includes('name="twitter:image" content="' + image + '"')) bad.add('Twitter image: ' + link)
  for (const key of ['og:image:alt', 'twitter:image:alt']) {
    if (html.split('"' + key + '" content="').length !== 2) bad.add(key + ' ' + link)
  }
  if (!image || (image.startsWith(origin + '/') && !existsSync(root + new URL(image).pathname)))
    bad.add('Image: ' + link)
}
console.log(pages.size, 'pages checked,', bad.size, 'issues')
if (bad.size) {
  console.error([...bad].slice(0, 10))
  process.exitCode = 1
}

// Compressed first-request assets (scripts, styles and preloads). Excludes on-demand data.
const { gzipSync } = await import('node:zlib')
const sizes = new Map()
for (const route of ['', 'home', 'head-to-head', 'track-record', 'events', 'fighters']) {
  const html = readFileSync(resolve(root, route, 'index.html'), 'utf8')
  const assets = new Set([...html.matchAll(/(?:href|src)="(\/assets\/[^"]+\.(?:js|css))"/g)].map(m => m[1]))
  if (!assets.size) throw Error('No entry assets for /' + route)
  let bytes = 0
  for (const path of assets) {
    if (!sizes.has(path)) sizes.set(path, gzipSync(readFileSync(root + path)).length)
    bytes += sizes.get(path)
  }
  console.log('/' + route, bytes, 'bytes gzip')
  if (bytes > 280 * 1024) throw Error('Initial asset budget exceeded on /' + route)
}
