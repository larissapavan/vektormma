import { useEffect, useState } from 'react'
import { ArrowUpRight, CircleHelp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { L } from '../../i18n/lang'
import { eventPath } from '../../seo/events'
import cards from '../../seo/dailyQuiz.json'
import { agendaDayInZone, brasiliaTimeZone } from '../../shared/data/agenda'
import { getMethodLabel } from '../../shared/data/fightLabels'

const answerKey = 'vektor:daily-mma-quiz'
const quizDay = () => agendaDayInZone(new Date(), brasiliaTimeZone)

function dailyQuestion(day: string, language: string) {
  const dayNumber = Math.floor(Date.parse(day) / 86_400_000)
  const index = dayNumber % cards.length
  const card = cards[index]
  const [first, second] = card.fighters
  const matchup = `${first} vs. ${second}`
  const event = `UFC ${card.number}`
  const methods = {
    knockout: L(language, 'Nocaute / TKO', 'Knockout / TKO', 'KO / TKO', 'Nocaut / TKO'),
    submission: L(language, 'Finalização', 'Submission', 'Soumission', 'Sumisión'),
    decision: L(language, 'Decisão', 'Decision', 'Décision', 'Decisión'),
  }
  const method = card.method === 'KO/TKO' ? 'knockout' : card.method === 'SUB' ? 'submission' : card.method?.endsWith('-DEC') ? 'decision' : null
  let type = 'winner'
  let prompt = L(
    language,
    `Quem venceu a luta entre ${first} e ${second} no ${event}?`,
    `Who won the fight between ${first} and ${second} at ${event}?`,
    `Qui a gagné le combat entre ${first} et ${second} à l’${event} ?`,
    `¿Quién ganó la pelea entre ${first} y ${second} en el ${event}?`,
  )
  let choices = card.fighters.map((name) => ({ id: name, label: name }))
  let correct = card.winner

  if (dayNumber % 3 === 1 && method) {
    type = 'method'
    prompt = L(
      language,
      `Como terminou a luta entre ${first} e ${second} no ${event}?`,
      `How did the fight between ${first} and ${second} end at ${event}?`,
      `Comment s’est terminé le combat entre ${first} et ${second} à l’${event} ?`,
      `¿Cómo terminó la pelea entre ${first} y ${second} en el ${event}?`,
    )
    choices = Object.entries(methods).map(([id, label]) => ({ id, label }))
    correct = method
  } else if (dayNumber % 3 === 2) {
    type = 'event'
    prompt = L(
      language,
      `Em qual evento ${matchup} foi a luta principal?`,
      `Which event did ${matchup} headline?`,
      `Quel événement avait pour combat principal ${matchup} ?`,
      `¿En qué evento fue ${matchup} la pelea estelar?`,
    )
    const distractors = [...cards.slice(index + 1), ...cards.slice(0, index)]
      .filter((other) => other.fighters[0] !== first || other.fighters[1] !== second)
      .slice(0, 2)
    choices = [card, ...distractors].map(({ number }) => ({ id: String(number), label: `UFC ${number}` }))
    correct = String(card.number)
  }

  const offset = dayNumber % choices.length
  return {
    id: `${day}:${card.slug}:${type}`,
    card,
    prompt,
    choices: [...choices.slice(offset), ...choices.slice(0, offset)],
    correct,
  }
}

function QuizQuestion({ day }: { day: string }) {
  const { i18n: { language } } = useTranslation()
  const question = dailyQuestion(day, language)
  const prefix = `${question.id}:`
  const [answer, setAnswer] = useState(() => {
    try {
      const value = localStorage.getItem(answerKey)
      return value?.startsWith(prefix) ? value.slice(prefix.length) : ''
    } catch {
      return ''
    }
  })
  const answered = question.choices.some(({ id }) => id === answer)
  const { winner, method, number } = question.card
  const methodLabel = getMethodLabel(method === 'SUB' ? 'Submission' : method, language)
  const finish = methodLabel[0].toLowerCase() + methodLabel.slice(1)

  function guess(value: string) {
    if (answered) return
    setAnswer(value)
    try {
      localStorage.setItem(answerKey, prefix + value)
    } catch {
      // A blocked storage API still allows the current question to be played.
    }
  }

  return (
    <section aria-labelledby="daily-quiz-title" className="rounded-md border border-[var(--rule)] bg-[var(--panel)] p-4 sm:p-5">
      <h2 id="daily-quiz-title" className="flex items-center gap-2 text-xl font-bold text-[var(--ink)]">
        <CircleHelp className="size-5 shrink-0" aria-hidden="true" />
        {L(language, 'Quiz diário de MMA', 'Daily MMA quiz', 'Quiz MMA du jour', 'Quiz diario de MMA')}
      </h2>
      <p className="mt-2 text-sm font-semibold text-[var(--ink)]">{question.prompt}</p>
      <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
        {question.choices.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === answer}
            disabled={answered}
            onClick={() => guess(id)}
            className={`min-h-11 rounded-sm border px-3 py-2 text-left text-sm font-semibold text-[var(--ink)] disabled:cursor-default ${id === answer ? 'border-[var(--ink)] bg-[var(--panel-hover)]' : 'border-[var(--rule)] enabled:hover:bg-[var(--panel-hover)]'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="status">
        {answered ? (
          <p className="mt-3 text-sm text-[var(--ink)]">
            <strong>{answer === question.correct
              ? L(language, 'Você acertou!', 'You got it!', 'Bonne réponse !', '¡Acertaste!')
              : L(language, 'Você errou.', 'Not quite.', 'Raté !', 'No acertaste.')}</strong>{' '}
            {L(
              language,
              `${winner} venceu por ${finish} no UFC ${number}.`,
              `${winner} won by ${method === 'KO/TKO' ? methodLabel : finish} at UFC ${number}.`,
              `${winner} a gagné par ${method === 'KO/TKO' ? methodLabel : finish} à l’UFC ${number}.`,
              `${winner} ganó por ${finish} en el UFC ${number}.`,
            )}
          </p>
        ) : null}
      </div>
      {answered ? (
        <Link to={eventPath(question.card.slug)} className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--ink)] underline underline-offset-4">
          {L(language, 'Ver card completo', 'View full card', 'Voir la carte complète', 'Ver cartelera completa')}
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      ) : null}
    </section>
  )
}

export function DailyQuiz() {
  const [day, setDay] = useState(quizDay)
  useEffect(() => {
    const update = () => setDay(quizDay())
    const timer = window.setInterval(update, 60_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return <QuizQuestion key={day} day={day} />
}
