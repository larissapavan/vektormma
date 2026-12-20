import {buildSeries, seriesBody, seriesText} from './src/seo/rivalries'
import { L } from './src/i18n/lang'
import {classes,divisionPath,divisionText} from './src/seo/division'
import { readdirSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import type { Plugin } from 'vite'
import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

import { UI_LANGS, langPath, localeTag, type UiLang } from './src/i18n/lang'
import { athleteSlug, athleteBody, athleteText, fightBody, fightText, fightersListBody, homeBody, type AthleteDetails, type SeoData } from './src/seo/athletes'
import { bodyHtml, routeHtml, sitemapXml, type BodyLink, type RouteText, type SiteInfo } from './src/seo/htmlMeta'
import { aboutBody, dataBody, listPageBody, modelBody, type PagesData } from './src/seo/pages'
import { athleteJsonLd, fightJsonLd, type Trail } from './src/seo/structuredData'
import { eventBody, eventJsonLd, eventPath, eventText, type EventFightSeo, type EventSeo } from './src/seo/events'
import { CONTACT_EMAIL, infoPage, INFO_PATHS, type InfoPageId } from './src/shared/data/legal'

const roster = JSON.parse(readFileSync(resolve('src/seo/athletes.json'),'utf8')) as SeoData
const series = buildSeries(
  JSON.parse(readFileSync(resolve('src/seo/events.json'),'utf8')),
  JSON.parse(readFileSync(resolve('src/seo/eventDetails.json'),'utf8')),
  new Set(roster.athletes.map(a=>a.slug)),
)
const historyPaths = Object.keys(series).filter(path=>!roster.fights.some(f=>path==='/fight/'+f.slug))

interface PageMetaFile {
  site: SiteInfo
  homeTitle: Record<UiLang, string>
  defaultDescription: Record<UiLang, string>
  pages: Record<UiLang, Record<string, RouteText>>
}

// Where the static copies of the pages link to, so a crawler that stops at the HTML can still walk the site.
const NAV_PATHS = ['/live', '/calendar', '/explore', '/mma', '/predictor', '/head-to-head', '/cancelled-fights', '/career', '/fighters', '/events', '/results', '/rankings', '/champions', '/record-book', '/gyms', '/track-record', '/pfl', '/one', '/bellator', '/rizin', '/ksw', '/lfa', '/cage-warriors', '/oktagon', '/jungle-fight', '/invicta', '/guide', '/about', '/contact', '/privacy', '/terms']

const INFO_BY_PATH = Object.fromEntries(Object.entries(INFO_PATHS).map(([id, path]) => [path, id as InfoPageId]))

/**
 * After the build, writes one copy of index.html per route and per language (/fighters, /en/fighters, /fr/fighters,
 * /es/fighters) with that page's own title, description, share tags, canonical address, hreflang links and text, plus one
 * page per UFC athlete (/athlete/jon-jones) and per announced fight (/fight/a-vs-b), and the sitemap. The text comes from the
 * same tables the app uses (src/shared/data/pageMeta.json, src/seo/athletes.json). Link previews and the first pass of a
 * search crawler read the HTML as served, before any script runs, so without this every address would show the home page's
 * tags. The app still takes over on load.
 */
function seoPages(): Plugin {
  let distDir = ''
  let root = ''
  return {
    name: 'seo-pages',
    apply: 'build',
    configResolved(config) {
      root = config.root
      distDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const template = readFileSync(join(distDir, 'index.html'), 'utf8')
      const data = JSON.parse(readFileSync(resolve(root, 'src/shared/data/pageMeta.json'), 'utf8')) as PageMetaFile
      const seo = JSON.parse(readFileSync(resolve(root, 'src/seo/athletes.json'), 'utf8')) as SeoData
      // Stats and fight history of each athlete: only the static pages read it, so the app never downloads it.
      const details = JSON.parse(readFileSync(resolve(root, 'src/seo/athleteDetails.json'), 'utf8')) as AthleteDetails
      const athleteSlugs = new Set(seo.athletes.map((athlete) => athlete.slug))
      // Rankings, champions, cards, results and rosters for the list pages (scripts/build_seo_pages.py).
      const pages = JSON.parse(readFileSync(resolve(root, 'src/seo/pages.json'), 'utf8')) as PagesData
      const pageContext = { athleteSlugs, fights: seo.fights }
      // Every UFC event page: the index and the fights of each (scripts/build_seo_pages.py).
      const events = JSON.parse(readFileSync(resolve(root, 'src/seo/events.json'), 'utf8')) as EventSeo[]
      const eventFights = JSON.parse(readFileSync(resolve(root, 'src/seo/eventDetails.json'), 'utf8')) as Record<string, EventFightSeo[]>
      const email = process.env.VITE_CONTACT_EMAIL?.trim() || CONTACT_EMAIL
      const paths = Object.keys(data.pages.pt)

      // The share images are drawn ahead of the build (scripts/build_og_images.py); a page without one keeps the site image.
      const imageFor = (kind: 'athletes' | 'fights' | 'events', slug: string) => {
        const path = `/og/${kind}/${slug}.jpg`
        return existsSync(resolve(root, `public${path}`)) ? path : undefined
      }
      // Start the route bundle while the browser is parsing the initial HTML.
      const assets = readdirSync(join(distDir,'assets'))
      const routes: Record<string,string> = {'/home':'Home','/events':'Events','/fighters':'Fighters'}
      const write = (lang: UiLang, path: string, html: string) => {
        const file = join(distDir, langPath(lang, path), 'index.html')
        mkdirSync(dirname(file), { recursive: true })
        const chunk = path.startsWith('/athlete/') ? 'AthleteDossier' : path.startsWith('/fight/') ? 'FightPage'
          : path.startsWith('/events/') ? 'EventPage' : routes[path]
        const js = chunk && assets.find(name=>name.startsWith(chunk+'-') && name.endsWith('.js'))
        if (js && !html.includes('href="/assets/'+js+'"')) {
          html = html.replace('</head>', '<link rel="modulepreload" crossorigin href="/assets/'+js+'" />\n  </head>')
        }
        writeFileSync(file, html)
      }

      for (const lang of UI_LANGS) {
        const table = (path: string): RouteText => data.pages[lang][path] ?? data.pages.pt[path]
        const nav: BodyLink[] = NAV_PATHS.filter((path) => data.pages.pt[path]).map((path) => ({ label: table(path).title, href: langPath(lang, path) }))
        const siteDescription = data.defaultDescription[lang]

        // The headings and descriptions of the About, Data and Model pages live in the translation file of each language.
        const locale = JSON.parse(readFileSync(resolve(root, `src/i18n/locales/${localeTag(lang)}.json`), 'utf8')) as Record<'about' | 'dataIntelligence' | 'model', Record<string, string>>

        for(const category of classes){
          const path=divisionPath(category)
          const text=divisionText(lang,category)
          const subset={...pages,ufc:{...pages.ufc,rankings:pages.ufc.rankings.filter(r=>r.category===category)}}
          const body=bodyHtml(listPageBody(lang,'/rankings',text,subset,pageContext) ?? {title:text.title,intro:text.description},nav)
          const champion = subset.ufc.rankings[0]?.entries.find(entry=>entry.rank===0)
          const image = champion ? imageFor('athletes',athleteSlug(champion.fighter)) : undefined
          write(lang,path,routeHtml(template,data.site,path,text,body,{lang,siteDescription,image}))
        }
        for (const path of paths) {
          const text = table(path)
          const info = INFO_BY_PATH[path]
          // The text pages carry their whole text, the fighters page a link to every athlete, the others their heading and description.
          const body = info
            ? bodyHtml(infoPage(info, lang, email), nav)
            : path === '/fighters'
              ? bodyHtml(fightersListBody(lang, text, seo.athletes), nav)
              : path === '/about'
                ? bodyHtml(aboutBody(lang, locale.about), nav)
                : path === '/data'
                  ? bodyHtml(dataBody(lang, locale.dataIntelligence, pages), nav)
                  : path === '/model'
                    ? bodyHtml(modelBody(lang, locale.model, pages.model), nav)
                : bodyHtml(listPageBody(lang, path, text, pages, pageContext) ?? { title: text.title, intro: text.description }, nav)
          write(lang, path, routeHtml(template, data.site, path, text, body, { lang, siteDescription }))
        }

        // The home page: Portuguese keeps the text of the template, the other languages get their own title and description.
        const home = bodyHtml(homeBody(lang, data.site.name, siteDescription, seo.fights), nav)
        const homeMeta = lang === 'pt' ? null : { title: data.homeTitle[lang], description: siteDescription }
        write(lang, '/', routeHtml(template, data.site, '/', homeMeta, home, { lang, siteDescription, rawTitle: true }))

        // Home > Fighters > athlete, and Home > Events > fight, for the breadcrumb of each page.
        const athleteTrail: Trail = { site: data.site.name, list: table('/fighters').title, listPath: '/fighters' }
        const fightTrail: Trail = { site: data.site.name, list: table('/events').title, listPath: '/events' }
        const historyHeading = L(lang,'Confrontos anteriores','Past matchups','Confrontations précédentes','Enfrentamientos anteriores')
        for (const path of historyPaths) {
          const pair = series[path]
          const image = imageFor('events',pair.meetings[0].slug) ?? imageFor('athletes',athleteSlug(pair.a))
          write(lang,path,routeHtml(template,data.site,path,seriesText(lang,pair),bodyHtml(seriesBody(lang,pair),nav),{lang,siteDescription,image}))
        }
        for (const athlete of seo.athletes) {
          const path = `/athlete/${athlete.slug}`
          const image = imageFor('athletes', athlete.slug)
          const text = athleteText(lang, athlete)
          const profile = athleteBody(lang, athlete, seo.fights, details[athlete.slug], athleteSlugs)
          const related = historyPaths.filter(p=>[series[p].a,series[p].b].includes(athlete.name))
          if (related.length) profile.sections?.push({heading:historyHeading,links:related.map(p=>({
            label:seriesText(lang,series[p]).title,href:langPath(lang,p)
          }))})
          const jsonLd = athleteJsonLd(data.site.url, lang, athlete, text, athleteTrail)
          write(lang, path, routeHtml(template, data.site, path, text, bodyHtml(profile, nav), { lang, siteDescription, image, jsonLd }))
        }
        for (const fight of seo.fights) {
          const path = `/fight/${fight.slug}`
          const image = imageFor('fights', fight.slug)
          const jsonLd = fightJsonLd(data.site.url, lang, fight, fightTrail, image)
          write(lang, path, routeHtml(template, data.site, path, fightText(lang, fight), bodyHtml(fightBody(lang, fight, { a: details[fight.a.slug], b: details[fight.b.slug], ...pages.fights?.[fight.slug] }), nav), { lang, siteDescription, image, jsonLd }))
        }
        events.forEach((event, index) => {
          const path = eventPath(event.slug)
          const fights = eventFights[event.slug] ?? []
          const jsonLd = eventJsonLd(data.site.url, lang, event, fights, fightTrail)
          const body = eventBody(lang, event, fights, athleteSlugs, { previous: events[index - 1], next: events[index + 1] })
          write(lang, path, routeHtml(template, data.site, path, eventText(lang, event), bodyHtml(body, nav), { lang, siteDescription, jsonLd, image: imageFor('events', event.slug) }))
        })
      }

      // Vercel answers an address with no file and no rewrite (vercel.json) with this page and a real 404 status. The app
      // still starts on it and shows its own not-found screen in the visitor's language.
      const ptNav: BodyLink[] = NAV_PATHS.filter((path) => data.pages.pt[path]).map((path) => ({ label: data.pages.pt[path].title, href: path }))
      const notFound = template
        .replace(/<title>[^<]*<\/title>/, () => `<title>Página não encontrada · ${data.site.name}</title>`)
        .replace(/\s*<link rel="canonical"[^>]*>/, '')
        .replace('</head>', () => '    <meta name="robots" content="noindex" />\n  </head>')
        .replace('<div id="root"></div>', () => `<div id="root">${bodyHtml({ title: 'Página não encontrada', intro: 'A página que você procura não existe ou foi movida.' }, ptNav)}</div>`)
      if (!notFound.includes('noindex') || notFound.includes('<div id="root"></div>')) throw new Error('seo: could not write 404.html')
      writeFileSync(join(distDir, '404.html'), notFound)

      const sitemapPaths =['/', ...classes.map(divisionPath), ...paths.filter((path) => path !== '/my-card' && path !== '/bout'), ...seo.athletes.map((athlete) => `/athlete/${athlete.slug}`), ...seo.fights.map((fight) => `/fight/${fight.slug}`), ...historyPaths, ...events.map((event) => eventPath(event.slug))]
      writeFileSync(join(distDir, 'sitemap.xml'), sitemapXml(data.site.url, sitemapPaths, UI_LANGS))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), seoPages()],
  define: {
    __SHARE_FILES__: JSON.stringify(Object.keys(JSON.parse(readFileSync(resolve('public/og/manifest.json'), 'utf8')))),
    __UFC_SERIES__: JSON.stringify(series),
    __PORTRAIT_FILES__: JSON.stringify(Object.fromEntries(
      (JSON.parse(readFileSync(resolve('src/seo/athletes.json'),'utf8')) as SeoData).athletes
        .filter(a=>a.photo && a.photo!==a.slug+'.webp').map(a=>[a.slug,a.photo])
    )),
    // Sent as ?v= with every API call (see api.ts): the API answers are cached by the browser for minutes to an hour,
    // and a new deploy must not read answers shaped for the old one. Vercel gives the commit; locally it is the start time.
    __BUILD_ID__: JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 8) ?? String(Date.now())),
  },
  server: {
    host: '127.0.0.1',
  },
  test: {
    environment: 'jsdom',
    // One jsdom per worker instead of one per file (creating them was close to half of the run). Files stay isolated.
    pool: 'vmThreads',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    testTimeout: 20000,
    // Every test file gets a jsdom of its own, a few hundred MB each. By default one worker per CPU is opened, and on a machine with
    // many cores and little free memory (a laptop with other programs open) the workers swap and the heavy pages (Matchup) time out.
    // Four is as fast as the default on a CI runner (four cores) and keeps a bigger machine from starving itself.
    maxWorkers: 4,
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
})
