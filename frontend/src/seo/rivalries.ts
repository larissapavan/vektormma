import { L, langPath, type UiLang } from '../i18n/lang'
import { athletePath, athleteSlug, eventDay, fightPath } from './athletes'
import type { EventSeo, EventFightSeo } from './events'
import { getMethodLabel } from '../shared/data/fightLabels'

export type Series = {
  a: string
  b: string
  meetings: { event: string; slug: string; date: string; winner: string; method: string | null; round: number | null }[]
}

export function buildSeries(events: EventSeo[], cards: Record<string, EventFightSeo[]>, athletes: Set<string>) {
  const pairs: Record<string, Series> = {}
  for (const event of events) {
    if (event.status !== 'past' || !event.date) continue
    for (const bout of cards[event.slug] ?? []) {
      if (!bout.winner || ![bout.a, bout.b].includes(bout.winner)) continue
      const [a,b] = [bout.a,bout.b].sort((x,y) => athleteSlug(x).localeCompare(athleteSlug(y),'en'))
      if (![a,b].every(n => athletes.has(athleteSlug(n))) || athleteSlug(a) === athleteSlug(b)) continue
      const path = fightPath(a,b)
      const pair = pairs[path] ??= {a,b,meetings:[]}
      if (pair.a !== a || pair.b !== b || pair.meetings.some(m=>m.slug===event.slug)) continue
      pair.meetings.push({event:event.name,slug:event.slug,date:event.date,winner:bout.winner,method:bout.method,round:bout.round})
    }
  }
  for (const [path, pair] of Object.entries(pairs)) {
    if (pair.meetings.length < 2) delete pairs[path]
    else pair.meetings.sort((a,b)=>b.date.localeCompare(a.date))
  }
  return pairs
}

export function seriesText(lang: UiLang, pair: Series) {
  const title = pair.a+' vs. '+pair.b+' · '+L(lang,'Histórico no UFC','UFC fight history','Historique UFC','Historial en UFC')
  const n = pair.meetings.length
  const description = L(lang,
    `Relembre ${n} confrontos com vencedor entre ${pair.a} e ${pair.b} no UFC. Veja os resultados por evento e compare os atletas.`,
    `Revisit ${n} UFC bouts with a winner between ${pair.a} and ${pair.b}. Explore each result and compare the fighters.`,
    `Retrouvez les ${n} combats avec vainqueur entre ${pair.a} et ${pair.b} à l’UFC. Consultez les résultats et comparez les athlètes.`,
    `Repasa ${n} peleas con ganador entre ${pair.a} y ${pair.b} en UFC. Consulta los resultados y compara a los atletas.`)
  return {title,description}
}

export function seriesBody(lang: UiLang, pair: Series) {
  const text = seriesText(lang,pair)
  return {title:text.title,intro:text.description,sections:[{
    heading:L(lang,'Resultados por evento','Results by event','Résultats par événement','Resultados por evento'),
    links:pair.meetings.map(m=>({
      label:[eventDay(m.date,lang),m.event,L(lang,'Vitória de ','Win for ','Victoire de ','Victoria de ')+m.winner,
        m.method && getMethodLabel(m.method,lang),m.round && 'R'+m.round].filter(Boolean).join(' · '),
      href:langPath(lang,'/events/'+m.slug)
    }))
  },{
    heading:L(lang,'Perfis','Profiles','Profils','Perfiles'),
    links:[pair.a,pair.b].map(name=>({label:name,href:langPath(lang,athletePath(name))}))
  }]}
}
