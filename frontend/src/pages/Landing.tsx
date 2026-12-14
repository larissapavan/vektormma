import { LandingHero } from './landing/LandingHero'
import { OrganizationsSection } from './landing/OrganizationsSection'

export function Landing() {
  return (
    <div className="mx-auto w-full max-w-[1376px] px-4 sm:px-6 lg:px-12">
      <div className="space-y-6 pt-5 sm:space-y-8 sm:pt-8">
        <LandingHero />
        <OrganizationsSection />
      </div>
    </div>
  )
}
