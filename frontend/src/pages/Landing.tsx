import { LandingHero } from './landing/LandingHero'
import { OrganizationsSection } from './landing/OrganizationsSection'

export function Landing() {
  return (
    <div className="mx-auto w-full max-w-[1376px] px-4 sm:px-6 lg:px-12">
      <div className="space-y-4 pt-3 sm:space-y-5 sm:pt-5">
        <LandingHero />
        <OrganizationsSection />
      </div>
    </div>
  )
}
