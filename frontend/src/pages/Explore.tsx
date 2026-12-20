import {Insights} from './Insights'
import { ArrowUpRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { L, localeTag } from '../i18n/lang'
import { apiBaseURL } from '../shared/services/apiBase'
import { getDivisionName } from '../shared/data/divisions'
import { ORG_LIST, ORGS, type OrgId } from '../shared/data/orgs'
import { readAgendaNationality } from '../shared/data/agenda'
import { FighterAvatar } from '../shared/components/FighterAvatar'
import { athletePath } from '../seo/athletes'
import paths from './world.json'
import './explore.css'

type Athlete = {
  name: string
  code: string
  division: string
  age: number | null
  history: [string, number][]
  rating: number
  penalty: number
  wins: number
  photo: string | null
}
type Result = {
  day: string
  division: string
  winner: string
  pick: string
  confidence: number
  favorite: string
  market: null | { a: string; b: string; price_a: string; price_b: string; url: string }
}
type Data = {
  day: string
  board: Athlete[]
  champions: [string, string, boolean, number | null, string, string][]
  teams: Record<string, [string, number][]>
  nations: Record<string, Record<string, [number, number]>>
  prospects: [OrgId, string, number, string][]
  results: Result[]
}
type Bout = [string, string, string, string, string, number | null]
type Tr = (p: string, e: string, f: string, s: string) => string
function useData<T>(suffix: string) {
  const [state, set] = useState<{ key: string; data: T | null }>()
  useEffect(() => {
    const abort = new AbortController()
    fetch(apiBaseURL + '/explorer' + suffix, { signal: abort.signal })
      .then((r) => {
        if (!r.ok) throw Error()
        return r.json()
      })
      .then((data) => {
        if (!abort.signal.aborted) set({ key: suffix, data })
      })
      .catch(() => {
        if (!abort.signal.aborted) set({ key: suffix, data: null })
      })
    return () => abort.abort()
  }, [suffix])
  return state?.key === suffix ? state.data : undefined
}
const gain = (a: Athlete) => a.history.at(-1)![1] - a.history[Math.max(0, a.history.length - 4)][1]
const distinct = (a: string[]) => [...new Set(a.filter(Boolean))].sort()
const pct = (n: number, d: number) => (d ? Number(((n / d) * 100).toFixed(1)).toLocaleString() + '%' : '—')
function Filter({
  title,
  options,
  value,
  set,
}: {
  title: string
  options: string[][]
  value: string
  set: (s: string) => void
}) {
  return (
    <label>
      {title}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {options.map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  )
}
function Rows({ items }: { items: [string, string | number, string][] }) {
  return (
    <ol className="vx-list">
      {items.map(([name, value, detail], i) => (
        <li key={name + i}>
          <small>{String(i + 1).padStart(2, '0')}</small>
          <span>
            <strong>{name}</strong>
            <small>{detail}</small>
          </span>
          <b>{value}</b>
        </li>
      ))}
    </ol>
  )
}
function Board({ data, t, lang, talent }: { data: Data; t: Tr; lang: string; talent: boolean }) {
  const [division, select] = useState('')
  const [q, search] = useState('')
  const [mode, change] = useState('rise')
  const [limit, more] = useState(20)
  const modes = [
    ['rise', t('Maior evolução', 'Biggest gains', 'Progression', 'Mayor progreso')],
    ['young', t('Até 25 anos', '25 and under', '25 ans ou moins', 'Hasta 25 años')],
    [
      'clean',
      t(
        'Sem derrota decisiva no UFC',
        'No UFC losses in decided fights',
        'Sans défaite décisive UFC',
        'Sin derrotas decisivas UFC',
      ),
    ],
    [
      'new',
      t('Uma luta decidida no UFC', 'One decided UFC fight', 'Un combat UFC décidé', 'Una pelea UFC decidida'),
    ],
    [
      'other',
      t('Invictos de outras organizações', 'Unbeaten elsewhere', 'Invaincus ailleurs', 'Invictos de otras ligas'),
    ],
  ]
  const other = talent && mode === 'other'
  const rows = data.board.filter(
    (a) =>
      (!division || a.division === division) &&
      a.name.toLowerCase().includes(q.trim().toLowerCase()) &&
      (!talent ||
        (mode === 'rise'
          ? a.history.length >= 4 && gain(a) > 0
          : mode === 'young'
            ? a.age !== null && a.age <= 25
            : mode === 'new'
              ? a.history.length === 1
              : a.wins === a.history.length)),
  )
  if (talent && mode === 'rise') rows.sort((a, b) => gain(b) - gain(a))
  return (
    <>
      <div className="vx-controls">
        {talent && (
          <Filter title={t('Recorte', 'View', 'Sélection', 'Vista')} options={modes} value={mode} set={change} />
        )}
        {!other && (
          <Filter
            title={t('Categoria', 'Division', 'Catégorie', 'División')}
            options={[
              ['', t('Todas', 'All', 'Toutes', 'Todas')],
              ...distinct(data.board.map((a) => a.division)).map((d) => [d, getDivisionName(d, lang)]),
            ]}
            value={division}
            set={select}
          />
        )}
        <label>
          {t('Atleta', 'Athlete', 'Athlète', 'Atleta')}
          <input type="search" value={q} onChange={(e) => search(e.target.value)} />
        </label>
      </div>
      {other ? (
        <>
          <p>
            {t(
              'Ativos com pelo menos quatro vitórias e nenhuma derrota na fonte, com luta desde o ano anterior.',
              'Active with four or more wins, no reported losses and a bout since last year.',
              'Actifs depuis l’année passée avec quatre victoires ou plus et aucune défaite signalée.',
              'Activos desde el año pasado con al menos cuatro victorias y ninguna derrota registrada.',
            )}
          </p>
          <Rows
            items={data.prospects
              .filter((x) => x[1].toLowerCase().includes(q.trim().toLowerCase()))
              .map(([org, n, w, d]) => [n, w + ' W', ORGS[org].shortName + ' · ' + getDivisionName(d, lang)])}
          />
        </>
      ) : (
        <>
          <p>
            {talent && mode === 'rise'
              ? t(
                  'Variação nas últimas três lutas decididas.',
                  'Change over the last three decided fights.',
                  'Variation sur les trois derniers combats décisifs.',
                  'Cambio en las últimas tres peleas decididas.',
                )
              : t(
                  'Atletas ativos do UFC. Abra um nome para consultar o histórico.',
                  'Active UFC athletes. Open a name for history.',
                  'Athlètes UFC actifs. Ouvrir un nom pour voir son historique.',
                  'Atletas activos del UFC. Abre un nombre para ver su historial.',
                )}
          </p>
          <details className="vx-note">
            <summary>{t('Como calculamos', 'Methodology', 'Méthode', 'Metodología')}</summary>
            <p>
              {t(
                'Elo inicial de 1.500, fator 32. Vitórias sobre adversários fortes valem mais. Somamos 60 vezes a diferença entre a taxa de vitórias e 50% e 60 vezes a diferença entre a participação nos golpes significativos e 50%. Usamos as últimas cinco lutas decididas do UFC e adicionamos 25 golpes para cada lado como ajuste. Após um ano sem resultado decisivo, descontamos 5 pontos por 30 dias completos, até 60. O gráfico mostra os pontos após cada luta, antes do desconto atual.',
                'Elo starts at 1,500 with K=32. Wins over stronger opponents earn more. Add 60 times the win rate above 50% and 60 times the significant strike share above 50%, using fractions over the last five decided UFC bouts and adding 25 strikes per side. After a year without a decision or finish, subtract 5 per full 30 days, capped at 60. The chart shows post-fight scores before the current deduction.',
                'Elo initial de 1 500, K=32. Les victoires contre les meilleurs rapportent plus. Sur cinq combats UFC décisifs, ajouter 60 fois chaque écart à 50 % pour le taux de victoire et la part des frappes significatives, en ajoutant 25 frappes par côté. Après un an, retirer 5 points par 30 jours sans résultat, maximum 60. Courbe après combat avant déduction.',
                'Elo inicial de 1500, K=32. Vencer a rivales fuertes vale más. Sumamos 60 veces cada diferencia respecto al 50% para victorias y cuota de golpes significativos en cinco peleas UFC decididas, añadiendo 25 golpes por lado. Tras un año sin resultado, se restan 5 puntos cada 30 días, hasta 60. Gráfico previo al descuento actual.',
              )}
            </p>
          </details>
          {rows.slice(0, limit).map((a, i) => {
            const values = a.history.map((x) => x[1]),
              min = Math.min(...values),
              span = Math.max(...values) - min || 1
            return (
              <details className="vx-athlete" key={a.name}>
                <summary>
                  <small>{String(i + 1).padStart(2, '0')}</small>
                  <FighterAvatar name={a.name} imageUrl={a.photo} className="size-12" />
                  <span>
                    <strong>{a.name}</strong>
                    <small>
                      {getDivisionName(a.division, lang)} · {a.wins} W / {values.length - a.wins} L{' '}
                      {a.age ? ' · ' + a.age + ' ' + t('anos', 'years', 'ans', 'años') : ''}
                    </small>
                  </span>
                  <b>{talent && mode === 'rise' ? '+' + gain(a) : a.rating}</b>
                </summary>
                <div className="vx-history">
                  <Link to={athletePath(a.name)}>
                    {a.name} <ArrowUpRight className="inline size-4" aria-hidden="true" />
                  </Link>{' '}
                  · Vektor {a.rating} {a.penalty > 0 && ' (−' + a.penalty + ')'}
                  {values.length > 1 && (
                    <svg aria-hidden="true" viewBox="0 0 400 78">
                      <polyline
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        points={values
                          .map((v, j) => [4 + (j * 392) / (values.length - 1), 72 - ((v - min) * 66) / span])
                          .join(' ')}
                      />
                    </svg>
                  )}
                  <div>
                    {a.history.map(([d, v], j) => (
                      <span key={j}>
                        {d} <b>{v}</b>
                      </span>
                    ))}
                  </div>
                </div>
              </details>
            )
          })}
          {!rows.length && <p>{t('Nenhum resultado', 'No results', 'Aucun résultat', 'Sin resultados')}</p>}
          {rows.length > limit && (
            <button className="ghost-action px-4" onClick={() => more(limit + 20)}>
              {t('Ver mais', 'Show more', 'Voir plus', 'Ver más')}
            </button>
          )}
        </>
      )}
    </>
  )
}
function Atlas({ data, lang, t }: { data: Data; lang: string; t: Tr }) {
  const codes = distinct([
    ...Object.keys(data.nations),
    ...data.board.map((a) => a.code),
    ...data.champions.map((c) => c[1]),
  ]).filter((c) => /^[a-z]{2}$/.test(c))
  const [code, choose] = useState(() => {
    const c = readAgendaNationality().toLowerCase()
    return codes.includes(c) ? c : 'br'
  })
  const labels = new Intl.DisplayNames(localeTag(lang), { type: 'region' })
  const country = (c: string) => labels.of(c.toUpperCase()) || c
  const athletes = data.board.filter((a) => a.code === code)
  const champs = data.champions.filter((c) => c[1] === code)
  const trend = Object.entries(data.nations[code] || {}).sort()
  const wins = trend.reduce((n, [, v]) => n + v[0], 0),
    total = trend.reduce((n, [, v]) => n + v[1], 0)
  const counts = new Map(codes.map((c) => [c, data.board.filter((a) => a.code === c).length]))
  return (
    <>
      <div className="vx-controls">
        <Filter
          title={t('País', 'Country', 'Pays', 'País')}
          value={code}
          set={choose}
          options={codes.map((c) => [c, country(c)]).sort((a, b) => a[1].localeCompare(b[1]))}
        />
      </div>
      <div className="vx-map">
        <svg
          viewBox="0 0 1080 450"
          aria-label={t(
            'Mapa de atletas ativos',
            'Active athletes map',
            'Carte des athlètes actifs',
            'Mapa de atletas activos',
          )}
        >
          {Object.entries(paths).map(([k, path]) => (
            <path
              key={k}
              d={path}
              onClick={() => counts.has(k) && choose(k)}
              style={{
                cursor: counts.has(k) ? 'pointer' : 'default',
                fill: code === k ? '#ff563f' : counts.has(k) ? 'white' : '#253545',
                opacity:
                  code === k || !counts.has(k) ? 1 : 0.24 + Math.min(0.7, Math.log2(1 + counts.get(k)!) / 10),
              }}
            >
              {counts.has(k) && (
                <title>
                  {country(k)} · {counts.get(k)}
                </title>
              )}
            </path>
          ))}
        </svg>
        <small>
          Natural Earth ·{' '}
          {t(
            'Mais claro indica mais atletas ativos',
            'Lighter means more active fighters',
            'Plus clair indique plus d’athlètes actifs',
            'Más claro indica más atletas activos',
          )}
        </small>
      </div>
      <h2>{country(code)}</h2>
      <div className="vx-grid">
        {[
          [athletes.length, t('Ativos no UFC', 'Active UFC', 'Actifs UFC', 'Activos UFC')],
          [
            new Set(champs.map((c) => c[0])).size,
            t('Campeões históricos', 'Champions all time', 'Champions historiques', 'Campeones históricos'),
          ],
          [
            pct(wins, total),
            wins + ' / ' + total + ' · ' + t('Internacional', 'International', 'International', 'Internacional'),
          ],
        ].map(([n, label]) => (
          <div key={label}>
            <b>{n}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <p>
        {t(
          'Primeiro país cadastrado por atleta. Apenas vitórias e derrotas do UFC entre países conhecidos e diferentes.',
          'First listed country per athlete. UFC wins and losses between distinct known countries only.',
          'Premier pays renseigné. Victoires et défaites UFC entre pays distincts connus.',
          'Primer país registrado. Victorias y derrotas UFC entre países conocidos distintos.',
        )}
      </p>
      <h3>{t('Cinturões do UFC', 'UFC titles', 'Titres UFC', 'Títulos UFC')}</h3>
      <p>
        {distinct(champs.map((c) => c[0])).map((n) => (
          <Link key={n} to={athletePath(n)}>
            {n}
            {champs.some((c) => c[0] === n && c[2]) ? ' ★' : ''}
          </Link>
        ))}
        {!champs.length && '—'}
      </p>
      <small>★ {t('Campeão atual', 'Current champion', 'Champion actuel', 'Campeón actual')}</small>
      <h3>
        {t(
          'Equipes dos atletas ativos',
          'Active athletes’ teams',
          'Équipes des athlètes actifs',
          'Equipos de atletas activos',
        )}
      </h3>
      <p>{data.teams[code]?.map(([gym, count]) => gym + ' (' + count + ')').join(' · ') || '—'}</p>
      <details className="vx-note">
        <summary>{t('Evolução anual', 'Annual record', 'Bilan annuel', 'Evolución anual')}</summary>
        {trend.reverse().map(([y, [w, n]]) => (
          <div key={y} className="vx-year">
            {y}
            <progress max={n} value={w} />
            {w}/{n} · {pct(w, n)}
          </div>
        ))}
      </details>
      <Rows items={athletes.slice(0, 20).map((a) => [a.name, a.rating, getDivisionName(a.division, lang)])} />
    </>
  )
}

function Records({ data, t, lang, market,upsets }: { data: Data; t: Tr; lang: string; market: boolean;upsets:boolean }) {
  const [org, choose] = useState('ufc'),
    [division, filter] = useState(''),
    [year, period] = useState(''),
    [kind, mode] = useState(upsets?'upset':'streak')
  const fights = useData<Bout[]>('?org=' + org)
  const bets = data.results.filter((r) => r.market)
  const all = t('Todos', 'All', 'Tous', 'Todos')
  const title = kind === 'old' || kind === 'young'
  const only = market || title || kind === 'upset'
  const source =
    market || kind === 'upset'
      ? data.results.map((r) => [r.day, r.division])
      : title
        ? data.champions.map((c) => [c[4], c[5]])
        : fights || []
  const match = (d: string, c: string) => (!division || division === c) && d.startsWith(year)
  const eligible = data.results.filter((r) => match(r.day, r.division)).length
  const sample = bets.filter((r) => match(r.day, r.division))
  function clear() {
    filter('')
    period('')
  }
  const items: [string, string | number, string][] = []
  const streak = new Map<string, number>(),
    best = new Map<string, number>()
  if(kind==='scouting'){
    const form = new Map<string,{wins:number,day:string}>()
    for(const [day,c,w,l] of fights||[]){
      if(!match(day,c))continue
      form.set(l,{wins:0,day})
      form.set(w,{wins:(form.get(w)?.wins??0)+1,day})
    }
    for(const [name,record] of form) if(record.wins>=2)items.push([name,record.wins,record.day])
  } else if (title) {
    for (const [n, , , age, d, c] of data.champions)
      if (age && match(d, c)) items.push([n, age, d + ' · ' + getDivisionName(c, lang)])
  } else if (kind === 'upset') {
    for (const r of sample)
      if (r.market && r.favorite !== r.winner)
        items.push([
          r.winner,
          Number(r.winner === r.market.a ? r.market.price_a : r.market.price_b),
          r.day + ' · ' + r.favorite,
        ])
  } else
    for (const [d, c, w, l, m, seconds] of fights || []) {
      if (!match(d, c)) continue
      if(kind==='wins'||kind==='finishes'){
        if(kind==='wins'||/^(KO|TKO|SUB)/i.test(m))best.set(w,(best.get(w)||0)+1)
      } else if (kind === 'streak') {
        streak.set(l, 0)
        const value = (streak.get(w) || 0) + 1
        streak.set(w, value)
        best.set(w, Math.max(value, best.get(w) || 0))
      } else if (kind === 'pairs') {
        const pair = [w, l].sort().join(' × ')
        best.set(pair, (best.get(pair) || 0) + 1)
      } else if (seconds && m.startsWith(kind)) items.push([w, seconds, l + ' · ' + d])
    }
  for (const [key, n] of best) if (n > 1) items.push([key, n, ''])
  const asc = ['young', 'KO', 'SUB'].includes(kind)
  items.sort((a, b) => (Number(a[1]) - Number(b[1])) * (asc ? 1 : -1))
  return (
    <>
      {kind==='scouting'&&<p>{t('Duas ou mais vitórias seguidas até a última luta decidida no filtro. A data indica a última vitória.','Two or more straight wins through the last decided bout in the filter. Date of last win shown.','Deux victoires consécutives ou plus à la fin de la sélection. Date de la dernière victoire.','Dos o más victorias seguidas hasta la última pelea decidida del filtro. Fecha de la última victoria.')}</p>}
      <div className="vx-controls">
        {!market && !upsets && (
          <Filter
            title={t('Recorde', 'Record', 'Record', 'Récord')}
            value={kind}
            set={(v) => {
              mode(v)
              clear()
              if(['young','old','upset'].includes(v))choose('ufc')
            }}
            options={[
              [
                'streak',
                t('Vitórias consecutivas', 'Win streaks', 'Victoires consécutives', 'Victorias consecutivas'),
              ],
              ['scouting', 'Vektor Scouting'],
              ['KO', 'KO / TKO · s'],
              ['wins', t('Mais vitórias','Most wins','Plus de victoires','Más victorias')],
              ['finishes', t('Mais vitórias por KO ou finalização','Most finishes','Plus de finitions','Más victorias por KO o sumisión')],
              ['SUB', 'SUB · s'],
              ['pairs', t('Rivalidades', 'Rivalries', 'Rivalités', 'Rivalidades')],
              [
                'young',
                t('Campeões mais jovens', 'Youngest champions', 'Plus jeunes champions', 'Campeones más jóvenes'),
              ],
              [
                'old',
                t(
                  'Campeões mais velhos',
                  'Oldest champions',
                  'Champions les plus âgés',
                  'Campeones más veteranos',
                ),
              ],
              ['upset', t('Zebras · cotação', 'Upsets · price', 'Surprises · cote', 'Sorpresas · cuota')],
            ]}
          />
        )}
        <Filter
          title={t('Organização', 'Promotion', 'Organisation', 'Organización')}
          value={org}
          set={(v) => {
            choose(v)
            clear()
          }}
          options={ORG_LIST.filter((o) => !only || o.id === 'ufc').map((o) => [o.id, o.shortName])}
        />
        <Filter
          title={t('Ano', 'Year', 'Année', 'Año')}
          value={year}
          set={period}
          options={[
            ['', all],
            ...distinct(source.map((x) => x[0].slice(0, 4)))
              .reverse()
              .map((y) => [y, y]),
          ]}
        />
        <Filter
          title={t('Categoria', 'Division', 'Catégorie', 'Categoría')}
          value={division}
          set={filter}
          options={[['', all], ...distinct(source.map((x) => x[1])).map((d) => [d, getDivisionName(d, lang)])]}
        />
      </div>
      {(market || kind === 'upset') && (
        <p>
          {t(
            'Abertura da DraftKings via ESPN. Apenas palpites do UFC registrados antes do dia da luta com resultado e duas cotações distintas.',
            'DraftKings opening prices via ESPN. Only UFC picks logged before fight day with a result and two distinct prices.',
            'Cotes initiales DraftKings via ESPN. Pronostics UFC antérieurs au jour du combat avec résultat et deux cotes distinctes.',
            'Cuotas de apertura de DraftKings vía ESPN. Solo pronósticos UFC previos al día de la pelea con resultado y dos cuotas distintas.',
          )}
        </p>
      )}
      {market ? (
        <>
          <div className="vx-grid">
            {[false, true].map((f) => {
              const n = sample.filter((r) => (f ? r.favorite : r.pick) === r.winner).length
              return (
                <div key={String(f)}>
                  <b>{pct(n, sample.length)}</b>
                  <small>
                    {f ? t('Favorito', 'Favorite', 'Favori', 'Favorito') : 'Vektor'} · {n}/{sample.length}
                  </small>
                </div>
              )
            })}
          </div>
          <p>
            {t('Cobertura das cotações', 'Price coverage', 'Couverture des cotes', 'Cobertura de cuotas')} ·{' '}
            {sample.length}/{eligible}
          </p>
          {sample
            .slice()
            .reverse()
            .map((r) => (
              <details className="vx-note" key={r.market?.url}>
                <summary>
                  {r.day} · {r.market?.a} × {r.market?.b}
                </summary>
                <p>
                  Vektor · {r.pick} ({Math.round(r.confidence * 100)}%)
                  <br />
                  DraftKings · {r.favorite} ({r.market?.price_a} / {r.market?.price_b})<br />
                  {t('Vencedor', 'Winner', 'Vainqueur', 'Ganador')} · {r.winner}
                  <a href={r.market?.url} target="_blank" rel="noreferrer">
                    ESPN <ArrowUpRight className="inline size-4" aria-hidden="true" />
                  </a>
                </p>
              </details>
            ))}
        </>
      ) : (
        <>
          {kind !== 'upset' && (
            <p>
              {title
                ? t(
                    'Idade ao conquistar o título indiscutível do UFC, quando conhecida.',
                    'Age at undisputed UFC title win where known.',
                    'Âge connu à la conquête du titre UFC incontesté.',
                    'Edad conocida al ganar el título indiscutido UFC.',
                  )
                : t(
                    'Somente lutas com vencedor no recorte. Tempos em segundos, considerando rounds de cinco minutos.',
                    'Decided bouts within filters only. Seconds assume five-minute rounds.',
                    'Combats avec vainqueur selon les filtres. Secondes sur rounds de cinq minutes.',
                    'Solo peleas con ganador en los filtros. Segundos con asaltos de cinco minutos.',
                  )}
            </p>
          )}
          <Rows items={items.slice(0, 30)} />
          {!items.length && (
            <p>
              {fights === undefined
                ? '…'
                : t('Sem dados disponíveis', 'No data available', 'Aucune donnée', 'Sin datos')}
            </p>
          )}
        </>
      )}
    </>
  )
}

export default function Explore() {
  const {
    i18n: { language: lang },
  } = useTranslation()
  const t: Tr = (...text) => L(lang, ...text)
  const [params] = useSearchParams()
  const data = useData<Data>('')
  const menus: Record<string, string> = {
    rating: 'Vektor Rating',
    talent: 'Vektor Momentum',
    map: t('Mapa mundial', 'World map', 'Carte mondiale', 'Mapa mundial'),
    records: 'Vektor Records',
    upsets:'Vektor Upsets',
    market: t('Modelo × mercado', 'Model × market', 'Modèle × marché', 'Modelo × mercado'),
  }
  const tab = Object.hasOwn(menus, params.get('tab') || '') ? params.get('tab')! : 'rating'
  return (
    <section className="vx">
      <header>
        <small>VEKTOR MMA / {data?.day}</small>
        <h1 className="font-display">{menus[tab]}</h1>
      </header>
      <nav>
        {Object.entries(menus).map(([k, label]) => (
          <Link key={k} aria-current={tab === k ? 'page' : undefined} to={'/explore?tab=' + k}>
            {label}
          </Link>
        ))}
      </nav>
      <Insights />
      {data === undefined ? (
        <p>…</p>
      ) : data === null ? (
        <p role="alert">
          {t('Dados indisponíveis', 'Data unavailable', 'Données indisponibles', 'Datos no disponibles')}
        </p>
      ) : tab === 'map' ? (
        <Atlas {...{ lang, t, data }} />
      ) : tab === 'market' || tab === 'records'||tab==='upsets' ? (
        <Records key={tab} {...{ lang, t, data }} market={tab === 'market'} upsets={tab==='upsets'} />
      ) : (
        <Board key={tab} {...{ lang, t, data }} talent={tab === 'talent'} />
      )}
    </section>
  )
}
