import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { getDivisionName } from '../../shared/data/divisions'
import { ORGS, type OrgId } from '../../shared/data/orgs'
import { useSpoilers } from '../../shared/hooks/useSpoilers'
import { compareMmaHistory, getMembershipAccount, searchMmaLibrary } from '../../shared/services/api'
import type { MmaLibraryItem, MmaResearchResult } from '../../shared/types/api'

const field = 'min-h-11 min-w-0 rounded-md border border-[var(--rule)] bg-[var(--panel)] px-3 text-sm'
const button = 'ghost-action min-h-11 px-3 text-sm'
const panel = 'rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-4'

export function MmaResearch() {
  const { i18n: { language: lang } } = useTranslation()
  const [premium, setPremium] = useState<boolean | null>(null)
  const [first, setFirst] = useState<MmaLibraryItem | null>(null)
  const [second, setSecond] = useState<MmaLibraryItem | null>(null)
  const [answer, setAnswer] = useState<Awaited<ReturnType<typeof compareMmaHistory>> | null>(null)
  const [divisions, setDivisions] = useState<string[]>([])
  const [division, setDivision] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const hideSpoilers = useSpoilers()
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    let current = true
    void getMembershipAccount().then((account) => {
      if (current) setPremium(account.premium)
    }).catch(() => {
      if (current) { setPremium(false); setError(true) }
    })
    return () => { current = false }
  }, [])

  async function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!first || !second) return
    const values = new FormData(event.currentTarget)
    const date = (key: string) => String(values.get(key) ?? '') || null
    const first_start = date('first_start')
    const first_end = date('first_end')
    const second_start = date('second_start')
    const second_end = date('second_end')
    setAnswer(null)
    setRevealed(false)
    if ((first_start && first_end && first_start > first_end) || (second_start && second_end && second_start > second_end)) {
      setError(true)
      return
    }
    setBusy(true)
    setError(false)
    try {
      const result = await compareMmaHistory({
        first: { org: first.org, name: first.name }, second: { org: second.org, name: second.name },
        first_start, first_end, second_start, second_end, division, method: String(values.get('method') ?? ''),
      })
      setDivisions(result.divisions)
      setAnswer(result)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  const dates = (side: 'first' | 'second') => (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="mb-1 text-sm font-semibold">{side === 'first' ? first?.name : second?.name}</legend>
      <label className="grid gap-1 text-xs">{L(lang, 'De', 'From', 'Du', 'Desde')}<input name={`${side}_start`} type="date" className={field} /></label>
      <label className="grid gap-1 text-xs">{L(lang, 'Até', 'Through', 'Au', 'Hasta')}<input name={`${side}_end`} type="date" className={field} /></label>
    </fieldset>
  )

  return (
    <section className="space-y-4">
      <Link to="/mma" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
        {L(lang, 'Voltar à central de MMA', 'Back to the MMA hub', 'Retour au centre MMA', 'Volver a la central de MMA')}
      </Link>
      <h1 className="text-4xl">{L(lang, 'Pesquisa histórica', 'Historical research', 'Recherche historique', 'Investigación histórica')}</h1>
      {premium === false ? <div className={panel}>
        <p>{L(lang, 'Compare cartéis entre organizações e épocas com o Premium.', 'Compare fight records across promotions and eras with Premium.', 'Comparez les palmarès entre organisations et époques avec Premium.', 'Compara historiales entre organizaciones y épocas con Premium.')}</p>
        <Link to="/predictor?membership=1&returnMma=research" className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
          {L(lang, 'Acessar conta', 'Open account', 'Ouvrir le compte', 'Abrir cuenta')}
        </Link>
      </div> : null}
      {premium === null ? <p role="status">{L(lang, 'Verificando acesso…', 'Checking access…', 'Vérification de l’accès…', 'Verificando acceso…')}</p> : null}
      {premium ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <FighterPicker lang={lang} number={1} selected={first} disabled={busy} onSelect={(item) => {
              setFirst(item); setAnswer(null); setDivisions([]); setDivision('')
            }} />
            <FighterPicker lang={lang} number={2} selected={second} disabled={busy} onSelect={(item) => {
              setSecond(item); setAnswer(null); setDivisions([]); setDivision('')
            }} />
          </div>
          {first && second ? <form onSubmit={(event) => void compare(event)} className={`${panel} space-y-3`}>
            <div className="grid gap-3 sm:grid-cols-2">{dates('first')}{dates('second')}</div>
            <div className="flex flex-wrap gap-2">
              <select aria-label={L(lang, 'Divisão', 'Division', 'Catégorie', 'División')} className={field} value={division} onChange={(event) => setDivision(event.target.value)}>
                <option value="">{L(lang, 'Todas as divisões', 'All divisions', 'Toutes les catégories', 'Todas las divisiones')}</option>
                {divisions.map((name) => <option key={name} value={name}>{getDivisionName(name, lang)}</option>)}
              </select>
              <select name="method" aria-label={L(lang, 'Tipo de vitória', 'Win method', 'Mode de victoire', 'Tipo de victoria')} className={field}>
                <option value="">{L(lang, 'Todos os resultados', 'All outcomes', 'Tous les résultats', 'Todos los resultados')}</option>
                <option value="ko">KO/TKO</option>
                <option value="submission">{L(lang, 'Finalização', 'Submission', 'Soumission', 'Sumisión')}</option>
                <option value="decision">{L(lang, 'Decisão', 'Decision', 'Décision', 'Decisión')}</option>
                <option value="other">{L(lang, 'Outra vitória', 'Other win', 'Autre victoire', 'Otra victoria')}</option>
              </select>
              <button type="submit" className={button} disabled={busy}>{L(lang, 'Comparar', 'Compare', 'Comparer', 'Comparar')}</button>
            </div>
          </form> : null}
          {answer && first && second ? hideSpoilers && !revealed
            ? <button type="button" className={button} onClick={() => setRevealed(true)}>
              {L(lang, 'Revelar resultados da pesquisa', 'Reveal research results', 'Révéler les résultats de recherche', 'Revelar resultados de investigación')}
            </button>
            : <div className="grid gap-3 sm:grid-cols-2">
              <ResearchRecord fighter={first} result={answer.results[0]} lang={lang} />
              <ResearchRecord fighter={second} result={answer.results[1]} lang={lang} />
            </div>
            : null}
        </>
      ) : null}
      {error ? <p role="alert">{L(lang, 'Não foi possível concluir a consulta. Confira as datas e o acesso à conta.', 'Could not complete the request. Check dates and account access.', 'Impossible de terminer la requête. Vérifiez les dates et l’accès au compte.', 'No se pudo completar la consulta. Revisa las fechas y el acceso a la cuenta.')}</p> : null}
    </section>
  )
}

function FighterPicker({ selected, lang, number, disabled, onSelect }: {
  selected: MmaLibraryItem | null; lang: string; number: number; disabled: boolean; onSelect: (item: MmaLibraryItem) => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<MmaLibraryItem[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const label = L(lang, `Lutador ${number}`, `Fighter ${number}`, `Combattant ${number}`, `Peleador ${number}`)
  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setFailed(false)
    try {
      setResults(await searchMmaLibrary({ q: query.trim(), kind: 'fighter' }))
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }
  return (
    <div className={`${panel} space-y-2`}>
      <form onSubmit={(event) => void search(event)} className="flex gap-2">
        <input aria-label={label} placeholder={label} value={query} maxLength={100} className={`${field} w-full`} onChange={(event) => setQuery(event.target.value)} />
        <button type="submit" className={button} disabled={disabled || loading || query.trim().length < 2}>{L(lang, 'Buscar', 'Search', 'Chercher', 'Buscar')}</button>
      </form>
      {selected ? <p className="font-semibold">{selected.name} · {ORGS[selected.org as OrgId]?.shortName}</p> : null}
      {results?.length ? <ul className="max-h-48 divide-y divide-[var(--rule)] overflow-y-auto">
        {results.map((item) => <li key={`${item.org}:${item.id}`}>
          <button type="button" disabled={disabled} className="min-h-11 w-full text-left text-sm hover:underline" onClick={() => { onSelect(item); setResults(null) }}>
            {item.name} · {ORGS[item.org as OrgId]?.shortName}
          </button>
        </li>)}
      </ul> : null}
      {failed ? <p role="alert">{L(lang, 'Busca indisponível.', 'Search unavailable.', 'Recherche indisponible.', 'Búsqueda no disponible.')}</p> : null}
      {results && !results.length ? <p>{L(lang, 'Nenhum lutador encontrado.', 'No fighters found.', 'Aucun combattant trouvé.', 'No se encontraron peleadores.')}</p> : null}
    </div>
  )
}

function ResearchRecord({ fighter, result, lang }: { fighter: MmaLibraryItem; result: MmaResearchResult; lang: string }) {
  const statuses: Record<string, string> = {
    win: L(lang, 'Vitória', 'Win', 'Victoire', 'Victoria'),
    loss: L(lang, 'Derrota', 'Loss', 'Défaite', 'Derrota'),
    draw: L(lang, 'Empate', 'Draw', 'Nul', 'Empate'),
    no_contest: 'NC',
  }
  return (
    <article className={panel}>
      <h2 className="text-2xl"><Link to={fighter.path} className="hover:underline">{fighter.name}</Link></h2>
      <p className="text-sm text-[var(--muted)]">{ORGS[fighter.org as OrgId]?.shortName}</p>
      <p className="py-2 font-semibold">
        {L(lang, `${result.wins} vitórias · ${result.losses} derrotas`, `${result.wins} wins · ${result.losses} losses`, `${result.wins} victoires · ${result.losses} défaites`, `${result.wins} victorias · ${result.losses} derrotas`)}
        {result.draws ? ` · ${result.draws} ${statuses.draw}` : ''}{result.no_contests ? ` · ${result.no_contests} NC` : ''}
      </p>
      {result.fights.length ? <ul className="max-h-[32rem] divide-y divide-[var(--rule)] overflow-y-auto text-sm">
        {result.fights.map((fight, index) => (
          <li key={`${fight.date}:${fight.opponent}:${index}`} className="py-2">
            <p className="font-semibold">{fight.opponent} · {statuses[fight.result] ?? fight.result}</p>
            <p className="text-[var(--muted)]">{[fight.date, fight.event_name, fight.division && getDivisionName(fight.division, lang), fight.method].filter(Boolean).join(' · ')}</p>
          </li>
        ))}
      </ul> : <p>{L(lang, 'Sem lutas para esses filtros.', 'No fights match these filters.', 'Aucun combat pour ces filtres.', 'No hay peleas con esos filtros.')}</p>}
    </article>
  )
}
