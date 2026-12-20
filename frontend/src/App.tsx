import {Changelog} from './pages/Changelog'
import {classes,divisionPath} from './seo/division'
import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'

import { ServerLoadingState } from './shared/components/ServerLoadingState'
import { TabbedLayout, type SectionTab } from './shared/components/TabbedLayout'
import { ErrorBoundary } from './shared/components/ErrorBoundary'
import { GENERIC_ORGS } from './shared/data/orgs'
import { MainLayout } from './layouts/MainLayout'
import { ThemeProvider } from './shared/context/ThemeContext'
import { Landing } from './pages/Landing'
import { NotFound } from './pages/NotFound'

const Predictor = lazy(() => import('./pages/Predictor').then((module) => ({ default: module.Predictor })))
const Status = lazy(() => import('./pages/Status'))
const Movements = lazy(() => import("./pages/Movements"))
const MmaLibrary = lazy(() => import('./pages/MmaLibrary').then((module) => ({ default: module.MmaLibrary })))
const Home = lazy(() => import('./pages/Home').then((module) => ({ default: module.Home })))
const UnifiedProfile = lazy(() => import("./pages/UnifiedProfile"))
const Bout=lazy(()=>import('./pages/Bout'))
const Live=lazy(()=>import('./pages/Live'))
const Fighters = lazy(() => import('./pages/Fighters').then((module) => ({ default: module.Fighters })))
const Events = lazy(() => import('./pages/Events').then((module) => ({ default: module.Events })))
const Results = lazy(() => import('./pages/Results').then((module) => ({ default: module.Results })))
const Month=lazy(()=>import('./pages/Month'))
const Explore=lazy(()=>import('./pages/Explore'))
const Rankings = lazy(() => import('./pages/Rankings').then((module) => ({ default: module.Rankings })))
const TrackRecord = lazy(() => import('./pages/TrackRecord').then((module) => ({ default: module.TrackRecord })))
const RecordBook = lazy(() => import('./pages/RecordBook').then((module) => ({ default: module.RecordBook })))
const CancelledFights = lazy(() =>
  import('./pages/CancelledFights').then((module) => ({ default: module.CancelledFights })),
)
const MyCard = lazy(() =>
  import('./pages/MyCard').then((module) => ({ default: module.MyCard })),
)
const Career = lazy(() => import('./pages/Career').then((module) => ({ default: module.Career })))
const Champions = lazy(() => import('./pages/Champions').then((module) => ({ default: module.Champions })))
const HeadToHead = lazy(() => import('./pages/HeadToHead').then((module) => ({ default: module.HeadToHead })))
const Model = lazy(() => import('./pages/Model').then((module) => ({ default: module.Model })))
const About = lazy(() => import('./pages/About').then((module) => ({ default: module.About })))
const Privacy = lazy(() => import('./pages/InfoPage').then((module) => ({ default: module.Privacy })))
const Terms = lazy(() => import('./pages/InfoPage').then((module) => ({ default: module.Terms })))
const Contact = lazy(() => import('./pages/InfoPage').then((module) => ({ default: module.Contact })))
const Guide = lazy(() => import('./pages/InfoPage').then((module) => ({ default: module.Guide })))
const DataIntelligence = lazy(() =>
  import('./pages/DataIntelligence').then((module) => ({ default: module.DataIntelligence })),
)
const AthleteDossier = lazy(() =>
  import('./pages/AthleteDossier').then((module) => ({ default: module.AthleteDossier })),
)
const EventPage = lazy(() => import('./pages/EventPage').then((module) => ({ default: module.EventPage })))
const FightPage = lazy(() => import('./pages/FightPage').then((module) => ({ default: module.FightPage })))

const Gyms = lazy(() => import('./pages/Gyms').then((module) => ({ default: module.Gyms })))
const GymDetail = lazy(() => import('./pages/GymDetail').then((module) => ({ default: module.GymDetail })))
const OrgHome = lazy(() => import('./pages/org/OrgHome').then((module) => ({ default: module.OrgHome })))
const OrgFighters = lazy(() => import('./pages/org/OrgFighters').then((module) => ({ default: module.OrgFighters })))
const OrgEvents = lazy(() => import('./pages/org/OrgEvents').then((module) => ({ default: module.OrgEvents })))
const OrgRankings = lazy(() => import('./pages/org/OrgRankings').then((module) => ({ default: module.OrgRankings })))
const OrgChampions = lazy(() => import('./pages/org/OrgChampions').then((module) => ({ default: module.OrgChampions })))

const aboutTabs: SectionTab[] = [
  { to: '/about', label: 'About', labelKey: 'nav.about' },
  { to: '/data', label: 'Data', labelKey: 'nav.data' },
  { to: '/model', label: 'System', labelKey: 'nav.system' },
  { to: '/track-record', label: 'Track record', labelKey: 'nav.trackRecord' },
]

/** The old matchup analysis page now lives in the predictor: keep its links working, with the same fighters. */
function MatchupRedirect() {
  const { search, hash } = useLocation()
  return <Navigate to={{ pathname: '/predictor', search, hash }} replace />
}

function App() {
  // A page that broke must not keep the next one from opening.
  const { pathname } = useLocation()
  return (
    <ThemeProvider>
      <MainLayout>
        <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={<ServerLoadingState />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/bout" element={<Bout/>}/>
              <Route path="/live" element={<Live/>}/>
              <Route path="/mma" element={<MmaLibrary />} />
              <Route path="/status" element={<Status />} />
              <Route path="/movements" element={<Movements />} />
              <Route path="/home" element={<Home />} />
              <Route path="/predictor" element={<Predictor />} />
              <Route path="/head-to-head" element={<HeadToHead />} />
              <Route path="/matchup-intelligence" element={<MatchupRedirect />} />
              <Route path="/cancelled-fights" element={<CancelledFights />} />
              <Route path="/my-card" element={<MyCard />} />
              <Route path="/career" element={<Career />} />
              <Route path="/fighters" element={<Fighters />} />
              <Route path="/fighters/:slug" element={<UnifiedProfile />} />
              <Route path="/athlete" element={<AthleteDossier />} />
              <Route path="/athlete/:name" element={<AthleteDossier />} />
              <Route path="/fight/:pair" element={<FightPage />} />
              <Route path="/events" element={<Events />} />
              <Route path="/events/:slug" element={<EventPage />} />
              <Route path="/results" element={<Results />} />
              <Route path="/calendar" element={<Month/>}/>
              <Route path="/explore" element={<Explore/>}/>
              <Route path="/rankings" element={<Rankings />} />
              {classes.map(category=><Route key={category} path={divisionPath(category)} element={<Rankings category={category}/>}/>)}
              <Route path="/gyms" element={<Gyms />} />
              <Route path="/gyms/:slug" element={<GymDetail />} />
              <Route path="/champions" element={<Champions />} />
              <Route path="/record-book" element={<RecordBook />} />
              <Route element={<TabbedLayout label="About this project" tabs={aboutTabs} />}>
                <Route path="/changelog" element={<Changelog />} />
                <Route path="/about" element={<About />} />
                <Route path="/data" element={<DataIntelligence />} />
                <Route path="/model" element={<Model />} />
                <Route path="/track-record" element={<TrackRecord />} />
              </Route>
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/guide" element={<Guide />} />
              {GENERIC_ORGS.map((org) => (
                <Route key={org.id} path={org.basePath}>
                  <Route index element={<OrgHome />} />
                  <Route path="fighters" element={<OrgFighters />} />
                  <Route path="events" element={<OrgEvents />} />
                  {org.hasRankings ? <Route path="rankings" element={<OrgRankings />} /> : null}
                  {org.hasChampions ? <Route path="champions" element={<OrgChampions />} /> : null}
                  <Route path="gyms" element={<Gyms />} />
                  <Route path="gyms/:slug" element={<GymDetail />} />
                </Route>
              ))}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </MainLayout>
    </ThemeProvider>
  )
}

export default App
