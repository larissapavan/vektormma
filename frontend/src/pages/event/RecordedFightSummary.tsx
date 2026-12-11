import { useState } from 'react'
import { useSpoilers } from '../../shared/hooks/useSpoilers'
import { L, localeTag } from '../../i18n/lang'
import { fightSummary } from '../../shared/data/orgFormat'
import { formatProbability } from '../../shared/data/probability'
import type { ResultFight } from '../../shared/types/api'

export function RecordedFightSummary({ fight, lang }: { fight: ResultFight; lang: string }) {
  const { pick } = fight
  const hidden = useSpoilers()
  const [revealed, setRevealed] = useState(false)
  const date = pick?.logged_at ? new Date(`${pick.logged_at}T00:00:00Z`) : null
  const savedAt = date && Number.isFinite(date.getTime())
    ? date.toLocaleDateString(localeTag(lang), { dateStyle: 'long', timeZone: 'UTC' })
    : null
  const method = fightSummary(fight, lang)
  const result = fight.outcome === 'win' && fight.winner
    ? [fight.winner, method].filter(Boolean).join(' · ')
    : fight.outcome === 'draw'
      ? L(lang, 'Empate', 'Draw', 'Match nul', 'Empate')
      : fight.outcome === 'no_contest'
        ? L(lang, 'Sem resultado (NC)', 'No contest', 'Sans résultat (NC)', 'Sin resultado (NC)')
        : L(lang, 'Aguardando resultado', 'Awaiting result', 'En attente du résultat', 'En espera del resultado')
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      <div className="border border-[var(--rule)] bg-[var(--panel)] p-4">
        <dt className="text-sm font-semibold text-[var(--muted)]">{L(lang, 'Previsão registrada antes da luta', 'Pre-fight prediction', 'Pronostic d’avant-combat', 'Predicción previa')}</dt>
        <dd className="mt-1 text-xl font-bold">{pick ? `${pick.predicted_winner} · ${formatProbability(pick.confidence)}` : L(lang, 'Sem previsão registrada', 'No saved prediction', 'Aucun pronostic enregistré', 'Sin predicción registrada')}</dd>
        {savedAt ? <dd className="text-sm text-[var(--muted)]"><time dateTime={pick?.logged_at ?? undefined}>{savedAt}</time></dd> : null}
        {pick?.model ? <dd className="text-sm text-[var(--muted)]">{L(lang, 'Versão do modelo', 'Model version', 'Version du modèle', 'Versión del modelo')} · {pick.model}</dd> : null}
      </div>
      <div className="border border-[var(--rule)] bg-[var(--panel)] p-4">
        <dt className="text-sm font-semibold text-[var(--muted)]">{L(lang, 'Resultado oficial', 'Official result', 'Résultat officiel', 'Resultado oficial')}</dt>
        <dd className="mt-1 text-lg font-bold">{hidden && !revealed && fight.outcome !== 'pending' ? (
          <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setRevealed(true)}>
            {L(lang, 'Revelar resultado', 'Reveal result', 'Révéler le résultat', 'Revelar resultado')}
          </button>
        ) : result}</dd>
      </div>
    </dl>
  )
}
