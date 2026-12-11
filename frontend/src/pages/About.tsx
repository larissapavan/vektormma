import type { ComponentType, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChartNoAxesColumn, Compass, Database, ExternalLink, Library, Mail, Users } from 'lucide-react'

import { L } from '../i18n/lang'
import { ABOUT_SOURCES, sourceName, sourceUse } from '../shared/data/aboutSources'
import { YouTubeIcon, InstagramIcon, TikTokIcon } from '../shared/components/SocialLinks'

const GITHUB_PROFILE = 'https://github.com/larissapavan'
const LINKEDIN_PROFILE = 'https://www.linkedin.com/in/larissacpavan/'

export function About() {
  const { t, i18n } = useTranslation()

  return (
    <div className="space-y-3 sm:space-y-4">
      <section aria-labelledby="about-title">
        <h1 id="about-title" className="mt-1.5 text-2xl font-bold text-[var(--text-main)] min-[390px]:text-3xl md:text-4xl">
          {t('about.title')}
        </h1>
        <p className="mt-2 max-w-3xl text-base leading-7">
          {t('about.description')}
        </p>
      </section>

      <AboutSection id="features" icon={Compass} title={t('about.features')}>
        <ul className="list-disc space-y-2 pl-5">
          <li>{t('about.follow')}</li>
          <li>{t('about.explore')}</li>
          <li>{t('about.analyze')}</li>
        </ul>
        <Link className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4" to="/mma">
          {t('nav.mmaHub')}
        </Link>
      </AboutSection>

      <AboutSection id="access" icon={Library} title={t('about.access')}>
        <p>{t('about.accessText')}</p>
      </AboutSection>

      <AboutSection id="who" icon={Users} title={t('about.who')}>
        <ul className="list-disc space-y-2 pl-5">
          <li>{t('about.whoText1')}</li>
          <li>{t('about.whoText2')}</li>
          <li>{t('about.whoText3')}</li>
        </ul>
      </AboutSection>

      <AboutSection id="name" icon={Compass} title={t('about.name')}>
        <ul className="list-disc space-y-2 pl-5">
          <li>{t('about.nameText1')}</li>
          <li>{t('about.nameText2')}</li>
        </ul>
      </AboutSection>

      <AboutSection id="data" icon={Database} title={t('about.coverage')}>
        <p>{t('about.coverageText')}</p>
      </AboutSection>

      <AboutSection id="disclaimer" icon={ChartNoAxesColumn} title={t('about.disclaimer')}>
        <p>{t('about.disclaimerText1')}</p>
        <p>{t('about.disclaimerText2')}</p>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <Link to="/model" className="inline-flex min-h-11 items-center underline underline-offset-4">{t('model.title')}</Link>
          <Link to="/track-record" className="inline-flex min-h-11 items-center underline underline-offset-4">
            {L(i18n.language, 'Histórico de acertos', 'Track record', 'Bilan des pronostics', 'Historial de aciertos')}
          </Link>
        </div>
      </AboutSection>

      <AboutSection id="contact" icon={Mail} title={t('about.contact')}>
        <p>
          {t('about.contactText')}{' '}
          <ExternalAnchor href={GITHUB_PROFILE}>github.com/larissapavan</ExternalAnchor>{' '}
          {L(i18n.language, 'ou', 'or', 'ou', 'o')}{' '}
          <ExternalAnchor href={LINKEDIN_PROFILE}>LinkedIn</ExternalAnchor>.
        </p>

        <div className="mt-4">
          <p className="mb-1 text-base font-bold text-[var(--ink)]">
            {L(i18n.language, 'Canais oficiais', 'Official channels', 'Canaux officiels', 'Canales oficiales')}
          </p>
          <div className="flex flex-wrap gap-x-6 text-base font-medium">
            <a
              href="https://www.youtube.com/@Vektor-MMA"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 text-[var(--ink)] underline decoration-[var(--rule)] underline-offset-4 hover:decoration-[var(--ink)]"
            >
              <YouTubeIcon className="h-4 w-4 text-[var(--ink)]" />
              <span>YouTube: @Vektor-MMA</span>
            </a>
            <a
              href="https://www.instagram.com/vektormma"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 text-[var(--ink)] underline decoration-[var(--rule)] underline-offset-4 hover:decoration-[var(--ink)]"
            >
              <InstagramIcon className="h-4 w-4 text-[var(--ink)]" />
              <span>Instagram: @vektormma</span>
            </a>
            <a
              href="https://www.tiktok.com/@vektormma"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 text-[var(--ink)] underline decoration-[var(--rule)] underline-offset-4 hover:decoration-[var(--ink)]"
            >
              <TikTokIcon className="h-4 w-4 text-[var(--ink)]" />
              <span>TikTok: @vektormma</span>
            </a>
          </div>
        </div>
      </AboutSection>

      <AboutSection id="sources" icon={Library} title={t('about.sources')} wide>
        <ul className="grid border-t-[3px] border-[var(--ink)] sm:grid-cols-2 sm:gap-x-8 xl:grid-cols-3">
          {ABOUT_SOURCES.map((source) => (
            <li key={source.name} className="border-b border-[var(--rule)] py-3">
              <p className="text-base font-semibold text-[var(--ink)]">
                {source.href ? <ExternalAnchor href={source.href}>{sourceName(source.name, i18n.language)}</ExternalAnchor> : sourceName(source.name, i18n.language)}
              </p>
              <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{sourceUse(source, i18n.language)}</p>
            </li>
          ))}
        </ul>

      </AboutSection>
    </div>
  )
}

function AboutSection({
  id,
  icon: Icon,
  title,
  children,
  wide = false,
}: {
  id: string
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
  title: string
  children: ReactNode
  /** Lists and grids take the full width; running text stays in a readable column. */
  wide?: boolean
}) {
  return (
    <section className="border-t-[3px] border-[var(--ink)] pt-5" aria-labelledby={`about-${id}`}>
      <div className="flex items-center gap-2.5">
        <div className="rounded-sm bg-[var(--panel)] p-2 text-[var(--ink)]">
          <Icon className="h-4 w-4" aria-hidden />
        </div>
        <h2 id={`about-${id}`} className="section-title">
          {title}
        </h2>
      </div>
      <div className={`mt-3 space-y-3 text-base leading-7 ${wide ? '' : 'max-w-3xl'}`}>{children}</div>
    </section>
  )
}

function ExternalAnchor({ href, children }: { href: string; children: ReactNode }) {
  const { i18n } = useTranslation()
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-[var(--text-main)] underline decoration-[var(--rule)] underline-offset-4 transition hover:decoration-[var(--ink)] focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
    >
      {children}
      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
      <span className="sr-only">{L(i18n.language, '(abre em nova aba)', '(opens in a new tab)', '(s’ouvre dans un nouvel onglet)', '(se abre en una pestaña nueva)')}</span>
    </a>
  )
}
