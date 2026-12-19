import { League } from "./League"
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Check, ChevronDown, Share2, X } from 'lucide-react'

import { L, langPath, uiLang } from '../i18n/lang'
import { PageHeader } from '../shared/components/ui/PageHeader'
import { Section, sectionActionClass } from '../shared/components/ui/Section'
import { pastCards, score, wasRight, type MyPick, type PastCard } from '../shared/data/myCard'
import { cardDay, outOf, resultMessage, scoreReading } from '../shared/data/myCardText'
import { formatProbability } from '../shared/data/probability'
import { useMyPicks } from '../shared/hooks/useMyPicks'
import { useUpcomingEvents } from '../shared/hooks/useUpcomingEvents'
import { copyText } from '../shared/utils/copyText'

const quietButton = 'inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-[15px] font-bold text-[var(--muted)] underline underline-offset-4 hover:text-[var(--ink)]'

export function MyCard() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const { events } = useUpcomingEvents()
  const { picks, today, settling, failed, remove } = useMyPicks(events)
  const past = pastCards(picks, today)
  const total = score(picks)

  return (
    <div className="space-y-8">
      <PageHeader
        title={t('nav.myCard')}
        description={L(lang, 'Histórico das escolhas registradas neste navegador e dos resultados oficiais.', 'Previously saved picks in this browser and their official results.', 'Pronostics enregistrés dans ce navigateur et résultats officiels.', 'Pronósticos guardados en este navegador y resultados oficiales.')}
        stats={
          total.fights
            ? [
                { label: L(lang, 'acertos seus', 'your right picks', 'vos pronostics justes', 'aciertos tuyos'), value: outOf(lang, total.you, total.fights) },
                { label: L(lang, 'acertos do modelo', 'the model’s right picks', 'ceux du modèle', 'aciertos del modelo'), value: outOf(lang, total.model, total.fights) },
              ]
            : undefined
        }
      />

      <League events={events}/>
      {past.length ? (
        <Section title={L(lang, 'Seu histórico', 'Your record', 'Votre bilan', 'Tu historial')} rows>
          <div className="space-y-2 border-b border-[var(--rule)] py-4">
            {total.fights ? <p className="max-w-[70ch] text-base leading-7">{scoreReading(total, lang)}</p> : null}
            {total.alone ? (
              <p className="max-w-[70ch] text-[15px] text-[var(--muted)]">
                {L(
                  lang,
                  `Fora dessa conta, lutas em que o modelo não tinha palpite: você acertou ${outOf(lang, total.aloneRight, total.alone)}.`,
                  `Not counted there, fights where the model had no pick: you got ${outOf(lang, total.aloneRight, total.alone)} right.`,
                  `Hors de ce compte, les combats sans pronostic du modèle : ${outOf(lang, total.aloneRight, total.alone)} de justes pour vous.`,
                  `Fuera de esa cuenta, peleas en las que el modelo no tenía pronóstico: acertaste ${outOf(lang, total.aloneRight, total.alone)}.`,
                )}
              </p>
            ) : null}
            <p role="status" className="text-[15px] text-[var(--muted)]">
              {settling
                ? L(lang, 'Conferindo os resultados…', 'Checking the results…', 'Vérification des résultats…', 'Revisando los resultados…')
                : failed
                  ? L(
                      lang,
                      'Não foi possível conferir os resultados agora. Seus palpites continuam salvos; tente de novo mais tarde.',
                      'The results could not be checked right now. Your picks are still saved; try again later.',
                      'Impossible de vérifier les résultats pour l’instant. Vos pronostics restent enregistrés ; réessayez plus tard.',
                      'No se pudieron revisar los resultados ahora. Tus pronósticos siguen guardados; inténtalo más tarde.',
                    )
                  : ''}
            </p>
          </div>
          {past.map((entry, index) => (
            <PastCardRow key={`${entry.date}-${entry.event}`} card={entry} open={index === 0} />
          ))}
        </Section>
      ) : (
        <p className="text-[var(--muted)]">{L(lang, 'Nenhum resultado no histórico deste navegador.', 'No results in this browser’s history.', 'Aucun résultat dans l’historique de ce navigateur.', 'No hay resultados en el historial de este navegador.')}</p>
      )}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <Link to="/track-record" className={sectionActionClass}>
          {L(lang, 'Ver o desempenho do modelo', 'See the model’s track record', 'Voir le bilan du modèle', 'Ver el desempeño del modelo')}
        </Link>
        {picks.length ? <EraseAll onErase={() => remove(() => true)} /> : null}
      </div>
    </div>
  )
}

/** One card already fought: its score in a line, and its fights on request. */
function PastCardRow({ card, open }: { card: PastCard; open: boolean }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const total = score(card.picks)
  const counted = total.fights + total.alone
  const pending = card.picks.filter((pick) => !pick.result).length
  const personalScore = outOf(lang, total.you + total.aloneRight, counted)
  const pendingLabel = L(
    lang,
    pending === 1 ? '1 luta pendente' : `${pending} lutas pendentes`,
    pending === 1 ? '1 fight pending' : `${pending} fights pending`,
    pending === 1 ? '1 combat en attente' : `${pending} combats en attente`,
    pending === 1 ? '1 pelea pendiente' : `${pending} peleas pendientes`,
  )
  return (
    <details open={open} className="group border-b border-[var(--rule)]">
      <summary className="row-link flex min-h-11 cursor-pointer items-center gap-4 px-3 py-4 hover:bg-[var(--panel)]">
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <span className="min-w-0">
            <span className="block text-lg font-bold leading-tight">{card.event}</span>
            <span className="text-[15px] text-[var(--muted)]">{cardDay(card.date, lang)}</span>
          </span>
          <span className="text-base">
            {counted ? (
              <>
                <strong className="font-bold tabular-nums">
                  {L(lang, `${personalScore} acertos`, `${personalScore} correct`, `${personalScore} de justes`, `${personalScore} aciertos`)}
                </strong>
                {pending ? ` · ${pendingLabel}` : null}
                {total.fights ? (
                  <>
                    {' · '}
                    {L(lang, 'Modelo', 'Model', 'Modèle', 'Modelo')} <strong className="font-bold tabular-nums">{outOf(lang, total.model, total.fights)}</strong>
                  </>
                ) : null}
              </>
            ) : !pending ? (
              <span className="text-[var(--muted)]">{L(lang, 'Nada contou neste card', 'Nothing counted on this card', 'Rien n’a compté sur cette carte', 'Nada contó en esta cartelera')}</span>
            ) : (
              <span className="text-[var(--muted)]">{pendingLabel}</span>
            )}
          </span>
        </span>
        <ChevronDown className="h-6 w-6 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="px-3 pb-5">
        <ul className="border-t border-[var(--rule)]">
          {card.picks.map((pick) => (
            <li key={`${pick.a}-${pick.b}`} className="space-y-2 border-b border-[var(--rule)] py-3 text-base">
              <p className="font-bold">{pick.a} <span className="font-normal text-[var(--muted)]">vs.</span> {pick.b}</p>
              <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-3">
                <div>
                  <dt className="text-sm text-[var(--muted)]">{L(lang, 'Resultado oficial', 'Official result', 'Résultat officiel', 'Resultado oficial')}</dt>
                  <dd><Outcome pick={pick} /></dd>
                </div>
                <div>
                  <dt className="text-sm text-[var(--muted)]">{L(lang, 'Seu palpite', 'Your pick', 'Votre pronostic', 'Tu pronóstico')}</dt>
                  <dd>{pick.winner} <Verdict right={wasRight(pick, pick.winner)} /></dd>
                </div>
                <div>
                  <dt className="text-sm text-[var(--muted)]">{L(lang, 'Previsão do modelo', 'Model prediction', 'Prédiction du modèle', 'Predicción del modelo')}</dt>
                  <dd>
                    {pick.model ? (
                      <>
                        {pick.model.winner} ({formatProbability(pick.model.probability)}) <Verdict right={wasRight(pick, pick.model.winner)} />
                      </>
                    ) : (
                      <span className="text-[var(--muted)]">{L(lang, 'Sem previsão', 'No prediction', 'Pas de prédiction', 'Sin predicción')}</span>
                    )}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
        {counted ? (
          <div className="mt-4">
            <ShareButton text={resultMessage(card.event, card.picks, lang)} />
          </div>
        ) : null}
      </div>
    </details>
  )
}

function Outcome({ pick }: { pick: MyPick }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  if (pick.result?.outcome === 'win' && pick.result.winner) {
    return <strong className="font-bold">{pick.result.winner}</strong>
  }
  const note = !pick.result
    ? L(lang, 'sem resultado ainda', 'no result yet', 'pas encore de résultat', 'sin resultado todavía')
    : pick.result.outcome === 'void'
      ? L(lang, 'não aconteceu', 'did not happen', 'n’a pas eu lieu', 'no se realizó')
      : L(lang, 'sem vencedor', 'no winner', 'sans vainqueur', 'sin ganador')
  return <span className="text-[var(--muted)]">{note}</span>
}

/** Right or wrong, as an icon and a word: never a colour alone. */
function Verdict({ right }: { right: boolean | null }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  if (right == null) return null
  return (
    <span className={`inline-flex items-center gap-1 align-bottom font-bold ${right ? 'text-[var(--positive)]' : ''}`}>
      {right ? <Check className="h-4 w-4" aria-hidden="true" /> : <X className="h-4 w-4" aria-hidden="true" />}
      {right ? L(lang, 'acertou', 'right', 'juste', 'acertó') : L(lang, 'errou', 'wrong', 'faux', 'falló')}
    </span>
  )
}

/** Opens the device's share sheet; where there is none, copies the message with the page's link. */
function ShareButton({ text }: { text: string }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const share = async () => {
    const url = new URL(langPath(uiLang(lang), '/my-card'), window.location.origin).toString()
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text, url })
        return
      } catch (error) {
        // The visitor closed the share sheet: nothing to do. Any other failure falls back to copying.
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    setState((await copyText(`${text}\n${url}`)) ? 'copied' : 'failed')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), 2200)
  }

  return (
    <button type="button" onClick={() => void share()} className="ghost-action inline-flex cursor-pointer items-center gap-2 px-4">
      {state === 'copied' ? <Check className="h-4 w-4" aria-hidden="true" /> : <Share2 className="h-4 w-4" aria-hidden="true" />}
      <span role="status">
        {state === 'copied'
          ? L(lang, 'Texto copiado', 'Text copied', 'Texte copié', 'Texto copiado')
          : state === 'failed'
            ? L(lang, 'Falha ao copiar', 'Copy failed', 'Échec de la copie', 'No se pudo copiar')
            : L(lang, 'Compartilhar', 'Share', 'Partager', 'Compartir')}
      </span>
    </button>
  )
}

/** Erasing is for good (there is no copy anywhere), so it is asked twice. */
function EraseAll({ onErase }: { onErase: () => void }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={quietButton}>
        {L(lang, 'Apagar todos os meus palpites', 'Erase all my picks', 'Effacer tous mes pronostics', 'Borrar todos mis pronósticos')}
      </button>
    )
  }
  return (
    <span role="group" className="flex flex-wrap items-center gap-x-5 gap-y-1">
      <span className="text-[15px]">{L(lang, 'Isso apaga também o seu histórico e não tem volta.', 'This erases your record too, and cannot be undone.', 'Cela efface aussi votre bilan, définitivement.', 'Esto también borra tu historial y no se puede deshacer.')}</span>
      <button type="button" autoFocus onClick={() => setAsking(false)} className={quietButton}>
        {L(lang, 'Cancelar', 'Cancel', 'Annuler', 'Cancelar')}
      </button>
      <button
        type="button"
        onClick={() => {
          onErase()
          setAsking(false)
        }}
        className={quietButton}
      >
        {L(lang, 'Apagar tudo', 'Erase everything', 'Tout effacer', 'Borrar todo')}
      </button>
    </span>
  )
}
