import { ArrowUpRight } from 'lucide-react'
import {NewsDesk,ScheduleRail} from './Edition'
import {homeSettings} from '../shared/components/Preferences'
import {useSpoilers} from '../shared/hooks/useSpoilers'
import {Spotlight} from './landing/Spotlight'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { L } from '../i18n/lang'
import { readAgendaNationality } from '../shared/data/agenda'
import { lazy, Suspense } from 'react'
import { LandingHero } from './landing/LandingHero'
import { OrganizationsSection } from './landing/OrganizationsSection'
import { FavoriteNews } from './landing/FavoriteNews'
import { WeekendSummary } from './landing/WeekendSummary'
import { useEventDay } from '../shared/hooks/useOrgData'
import { useRecentResults } from '../shared/hooks/useRecentResults'

const DailyQuiz = lazy(() => import('./landing/DailyQuiz').then(module => ({default: module.DailyQuiz})))

export function Landing() {
  const { i18n: { language } } = useTranslation()
  const [off]=useState(homeSettings)
  const [quizOpened, openQuiz] = useState(false)
  const hidden=useSpoilers()
  const today = useEventDay()
  const [lastNationality] = useState(readAgendaNationality)
  const { data, loading, error } = useRecentResults(14, true)
  const results = data?.events ?? []
  return (
    <div className="mx-auto w-full max-w-[1376px] px-4 sm:px-6 lg:px-12">
      <div className="flex flex-col gap-4 pt-3 sm:gap-5 sm:pt-5">
        <LandingHero nationality={lastNationality} resultsLoading={loading} results={results} today={today} />
        {error && <p role="status" className="text-sm text-[var(--muted)]">{error}</p>}
        <ScheduleRail/>
        {!off.includes('news') && !hidden && <NewsDesk results={results}/>}

        {!off.includes('week') && !hidden && <WeekendSummary nationality={lastNationality} results={data?.events ?? null} />}
        {!off.includes('spot') && !hidden && <Spotlight today={today} code={lastNationality}/>}
        {!off.includes('news') && <FavoriteNews results={data?.events ?? null} today={today} />}
        <nav className="desk-nav"><Link to="/live">{L(language,"Central de resultados","Results desk","Résultats en direct","Central de resultados")} <ArrowUpRight size={15} className="inline" aria-hidden="true" /></Link><Link to="/calendar">{L(language,"Calendário mensal","Monthly calendar","Calendrier mensuel","Calendario mensual")}</Link></nav>
        <OrganizationsSection />
        {!off.includes('quiz') && !hidden && <details className="ops" onToggle={e => { if (e.currentTarget.open) openQuiz(true) }}>
          <summary>{L(language,'Quiz do dia','Daily quiz','Quiz du jour','Quiz del día')}</summary>
          {quizOpened && <Suspense fallback={<p role="status">…</p>}><DailyQuiz /></Suspense>}
        </details>}
      </div>
    </div>
  )
}
