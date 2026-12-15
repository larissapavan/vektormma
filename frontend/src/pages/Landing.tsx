import { LandingHero } from './landing/LandingHero'
import { OrganizationsSection } from './landing/OrganizationsSection'
import { FavoriteNews } from './landing/FavoriteNews'
import { useEventDay } from '../shared/hooks/useOrgData'
import { useRecentResults } from '../shared/hooks/useRecentResults'

export function Landing() {
  const today = useEventDay()
  const { data } = useRecentResults(14, true)
  const results = data?.events ?? []
  return (
    <div className="mx-auto w-full max-w-[1376px] px-4 sm:px-6 lg:px-12">
      <div className="flex flex-col gap-4 pt-3 sm:gap-5 sm:pt-5">
        <LandingHero results={results} today={today} />
        <FavoriteNews results={data?.events ?? null} today={today} />
        <OrganizationsSection />
      </div>
    </div>
  )
}
