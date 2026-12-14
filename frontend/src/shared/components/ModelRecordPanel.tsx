import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, X } from 'lucide-react'

import { L, formatDecimal, localeTag } from '../../i18n/lang'
import { formatProbability } from '../data/probability'
import { getModelRecord } from '../services/api'
import type { FighterModelRecord, FighterRecord } from '../types/api'

const FIRST_SHOWN = 4

function monthYear(day: string | null, lang: string): string {
  const date = day ? new Date(`${day}T00:00:00`) : null
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(localeTag(lang), { month: 'short', year: 'numeric' }) : '—'
}

/**
 * How the model has done on one fighter's fights: the test on past fights and the live picks, apart. Nothing is drawn for a
 * fighter with neither, or while it loads or fails: it adds to a profile and is never needed by it.
 */
export function ModelRecordPanel({ name }: { name: string }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const [found, setFound] = useState<{ name: string; record: FighterModelRecord } | null>(null)

  useEffect(() => {
    let cancelled = false
    getModelRecord(name)
      .then((record) => {
        if (!cancelled) setFound({ name, record })
      })
      .catch((error) => console.error(error))
    return () => {
      cancelled = true
    }
  }, [name])

  const record = found?.name === name ? found.record : null
  if (!record || (!record.backtest && !record.live)) return null
  const title = L(lang, `O modelo e ${name}`, `The model and ${name}`, `Le modèle et ${name}`, `El modelo y ${name}`)
  return (
    <section aria-label={title} className="mt-5 space-y-3 border-t border-[var(--rule)] pt-4">
      <h3 className="text-xl font-bold leading-tight">{title}</h3>
      {record.backtest ? (
        <Block
          title={L(lang, 'Teste em lutas passadas', 'Test on past fights', 'Test sur des combats passés', 'Prueba con peleas pasadas')}
          period={record.start && record.end ? `${monthYear(record.start, lang)} – ${monthYear(record.end, lang)}` : undefined}
          note={L(
            lang,
            'Cada luta foi prevista por uma versão que só tinha visto lutas anteriores.',
            'Each fight was predicted by a version that had only seen earlier fights.',
            'Chaque combat a été prédit par une version qui n’avait vu que des combats antérieurs.',
            'Cada pelea la pronosticó una versión que solo había visto peleas anteriores.',
          )}
          record={record.backtest}
        />
      ) : null}
      {record.live ? (
        <Block
          title={L(lang, 'Palpites ao vivo', 'Live picks', 'Pronostics en direct', 'Pronósticos en vivo')}
          note={L(lang, 'Salvos antes de cada luta.', 'Saved before each fight.', 'Enregistrés avant chaque combat.', 'Guardados antes de cada pelea.')}
          record={record.live}
        />
      ) : null}
    </section>
  )
}

function Block({ title, period, note, record }: { title: string; period?: string; note: string; record: FighterRecord }) {
  const { i18n: { language: lang } } = useTranslation()
  const [all, setAll] = useState(false)
  const shown = all ? record.picks : record.picks.slice(0, FIRST_SHOWN)
  const { fights, correct, wins, accuracy_low: low, accuracy_high: high } = record
  const percent = new Intl.NumberFormat(localeTag(lang), { style: 'percent' })

  return (
    <div className="overflow-hidden rounded-md border border-[var(--rule)] bg-[var(--panel)]">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[var(--rule)] bg-[var(--brand-wash)] px-3 py-2.5 sm:px-4">
        <div>
          <h4 className="text-sm font-bold">{title}</h4>
          {period ? <p className="text-xs text-[var(--muted)]">{period}</p> : null}
        </div>
        <p className="font-semibold tabular-nums">
          {L(lang, `${correct} de ${fights} acertos`, `${correct} of ${fights} correct`, `${correct} sur ${fights} corrects`, `${correct} de ${fights} aciertos`)}
        </p>
      </div>
      {shown.length ? (
        <ul className="divide-y divide-[var(--rule)]">
          {shown.map((pick) => {
            const mark = pick.correct ? L(lang, 'Acerto', 'Right', 'Juste', 'Acierto') : L(lang, 'Erro', 'Wrong', 'Faux', 'Error')
            const MarkIcon = pick.correct ? Check : X
            return (
              <li key={`${pick.date}-${pick.opponent}`} className="flex items-center justify-between gap-2 px-3 py-2 sm:px-4">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">vs. {pick.opponent}</p>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">
                    {pick.won ? L(lang, 'Vitória', 'Win', 'Victoire', 'Victoria') : L(lang, 'Derrota', 'Loss', 'Défaite', 'Derrota')} · {monthYear(pick.date, lang)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs tabular-nums text-[var(--muted)]">
                    {L(lang, 'Chance', 'Win chance', 'Chance', 'Probabilidad')} {formatProbability(pick.chance)}
                  </p>
                  <p className={`mt-0.5 inline-flex items-center gap-1 text-xs font-semibold ${pick.correct ? 'text-[var(--positive)]' : 'text-[var(--muted)]'}`}>
                    <MarkIcon className="h-3.5 w-3.5" aria-hidden="true" />{mark}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-start gap-x-4 border-t border-[var(--rule)] px-3 sm:px-4">
        {record.picks.length > FIRST_SHOWN ? (
          <button type="button" onClick={() => setAll((current) => !current)} aria-expanded={all} className="min-h-11 text-sm font-semibold underline underline-offset-4">
            {all ? L(lang, 'Mostrar menos', 'Show fewer', 'Afficher moins', 'Mostrar menos')
              : L(lang, `Mostrar as ${record.picks.length} lutas`, `Show all ${record.picks.length} fights`, `Afficher les ${record.picks.length} combats`, `Mostrar las ${record.picks.length} peleas`)}
          </button>
        ) : null}
        <details className="group min-w-0 text-xs text-[var(--muted)]">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            {L(lang, 'Como foi avaliado', 'How it was scored', 'Méthode d’évaluation', 'Cómo se evaluó')}
            <ChevronDown className="h-3.5 w-3.5 group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="space-y-1 pb-3">
            <p>{note}</p>
            <p>{L(lang, 'Vitórias esperadas', 'Expected wins', 'Victoires attendues', 'Victorias esperadas')} {formatDecimal(record.expected_wins, 1, lang)} · {L(lang, 'Vitórias reais', 'Actual wins', 'Victoires réelles', 'Victorias reales')} {wins}</p>
            {fights >= 5 && low != null && high != null ? (
              <p>{L(lang, 'Intervalo estimado de acerto', 'Estimated accuracy interval', 'Intervalle estimé de réussite', 'Intervalo estimado de acierto')} {percent.format(low)}–{percent.format(high)}</p>
            ) : (
              <p>{L(lang, 'Amostra pequena.', 'Small sample.', 'Petit échantillon.', 'Muestra pequeña.')}</p>
            )}
          </div>
        </details>
      </div>
    </div>
  )
}
