import {L} from '../i18n/lang'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { ABOUT_SOURCES, sourceName, sourceUse } from '../shared/data/aboutSources'
import { INFO_PATHS } from '../shared/data/legal'

const linkClass = 'inline-flex min-h-11 items-center font-semibold underline decoration-[var(--rule)] underline-offset-4 hover:decoration-current'
const sectionClass = 'space-y-1 border-t border-[var(--rule)] pt-4'
const summaryClass = 'min-h-11 cursor-pointer py-2.5 font-semibold'

export function About() {
  const { t, i18n: { language: lang } } = useTranslation()

  return (
    <article className="reading-column max-w-3xl space-y-5 leading-7 sm:space-y-6" aria-labelledby="about-title">
      <header>
        <h1 id="about-title" className="text-3xl font-bold md:text-4xl">{t('about.title')}</h1>
        <p className="mt-2 text-[var(--muted)]">{t('about.description')}</p>
        <Link className={linkClass} to="/mma">{t('nav.mmaHub')}</Link>
        <p>{L(lang,'O Vektor MMA é um projeto independente de Larissa Pavan. A plataforma combina históricos de lutas, estatísticas e modelos preditivos. Os testes retrospectivos e os resultados das previsões registradas são apresentados separadamente.','Vektor MMA is an independent project by Larissa Pavan. It combines fight histories, statistics and predictive models. Backtests and recorded predictions are reported separately.','Vektor MMA est un projet indépendant de Larissa Pavan. Il associe historiques, statistiques et modèles prédictifs. Les tests rétrospectifs sont séparés des pronostics enregistrés.','Vektor MMA es un proyecto independiente de Larissa Pavan. Combina historiales, estadísticas y modelos predictivos. Los análisis retrospectivos se separan de los pronósticos registrados.')}</p>
        <Link to="/changelog" className={linkClass}>{L(lang,'Novidades','What’s new','Nouveautés','Novedades')} →</Link>
      </header>

      <section className={sectionClass} aria-labelledby="about-access">
        <h2 id="about-access" className="text-xl font-bold">{t('about.access')}</h2>
        <p>{t('about.accessText')}</p>
      </section>

      <section className={sectionClass} aria-labelledby="about-coverage">
        <h2 id="about-coverage" className="text-xl font-bold">{t('about.coverage')}</h2>
        <p>{t('about.coverageText')}</p>
        <div className="flex flex-wrap gap-x-5">
          <Link className={linkClass} to="/data">{t('nav.data')}</Link>
          <Link className={linkClass} to="/model">{t('model.title')}</Link>
          <Link className={linkClass} to="/track-record">{t('nav.trackRecord')}</Link>
        </div>
        <details>
          <summary className={summaryClass}>{t('about.sources')}</summary>
          <ul className="divide-y divide-[var(--rule)] text-sm">
            {ABOUT_SOURCES.map((source) => (
              <li key={source.name} className="py-2">
                {source.href ? (
                  <a href={source.href} className="font-semibold underline underline-offset-4">{sourceName(source.name, lang)}</a>
                ) : <strong>{sourceName(source.name, lang)}</strong>}
                <p className="text-[var(--muted)]">{sourceUse(source, lang)}</p>
              </li>
            ))}
          </ul>
        </details>
      </section>

      <section className={sectionClass} aria-labelledby="about-project">
        <h2 id="about-project" className="text-xl font-bold">{t('about.who')}</h2>
        <p>{t('about.whoText')}</p>
        <details>
          <summary className={summaryClass}>{t('about.name')}</summary>
          <p className="text-[var(--muted)]">{t('about.nameText')}</p>
        </details>
        <Link className={linkClass} to={INFO_PATHS.contact}>{t('about.contact')}</Link>
      </section>
    </article>
  )
}
