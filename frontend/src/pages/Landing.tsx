import {homeSettings} from '../shared/components/Preferences'
import {useSpoilers} from '../shared/hooks/useSpoilers'
import {Spotlight} from './landing/Spotlight'
import { ArrowUpRight, Globe } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { L } from '../i18n/lang'
import { agendaNationalityId, readAgendaNationality } from '../shared/data/agenda'
import { DailyQuiz } from './landing/DailyQuiz'
import { LandingHero } from './landing/LandingHero'
import { OrganizationsSection } from './landing/OrganizationsSection'
import { FavoriteNews } from './landing/FavoriteNews'
import { WeekendSummary } from './landing/WeekendSummary'
import { useEventDay } from '../shared/hooks/useOrgData'
import { useRecentResults } from '../shared/hooks/useRecentResults'

export function Landing() {
  const { i18n: { language } } = useTranslation()
  const [off]=useState(homeSettings)
  const hidden=useSpoilers()
  const today = useEventDay()
  const [lastNationality] = useState(readAgendaNationality)
  const { data, loading } = useRecentResults(14, true)
  const results = data?.events ?? []
  return (
    <div className="mx-auto w-full max-w-[1376px] px-4 sm:px-6 lg:px-12">
      <div className="flex flex-col gap-4 pt-3 sm:gap-5 sm:pt-5">
        <LandingHero resultsLoading={loading} results={results} today={today} />
        <Link
          to={{ pathname: '/mma', search: lastNationality ? `?nationality=${lastNationality}` : '', hash: `#${agendaNationalityId}` }}
          className="inline-flex min-h-11 w-fit max-w-full items-center gap-2 rounded-md border border-[var(--rule)] bg-[var(--panel)] px-3 py-2 text-sm font-semibold hover:bg-[var(--panel-hover)]"
        >
          <Globe className="size-4 shrink-0" aria-hidden="true" />
          {L(language, 'Agenda por nacionalidade', 'Schedule by nationality', 'Calendrier par nationalité', 'Calendario por nacionalidad')}
          <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
        {/* Keep the quiz buttons stationary when the schedule arrives. */}
        {!off.includes('quiz') && !hidden && <DailyQuiz />}
        {!off.includes('week') && !hidden && <WeekendSummary nationality={lastNationality} results={data?.events ?? null} />}
        {!off.includes('spot') && !hidden && <Spotlight today={today} code={lastNationality}/>}
        {!off.includes('news') && <FavoriteNews results={data?.events ?? null} today={today} />}
        <nav className="desk-nav"><Link to="/live">{L(language,"Central de resultados","Results desk","Résultats en direct","Central de resultados")} ↗</Link><Link to="/calendar">{L(language,"Calendário mensal","Monthly calendar","Calendrier mensuel","Calendario mensual")}</Link></nav>
        <OrganizationsSection />
      </div>
    </div>
  )
}
