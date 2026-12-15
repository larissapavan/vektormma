import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { INFO_PATHS } from '../data/legal'
import { BrandMark } from './BrandMark'
import { SocialLinks } from './SocialLinks'

const linkClass = 'inline-flex min-h-10 items-center leading-snug underline-offset-4 hover:text-[var(--ink)] hover:underline'

export function SiteFooter({ dataDate, className = '' }: { dataDate?: string | null; className?: string }) {
  const { t, i18n: { language: lang } } = useTranslation()
  const groups = [
    {
      label: L(lang, 'Modelo e dados', 'Model and data', 'Modèle et données', 'Modelo y datos'),
      links: [
        { to: '/model', label: L(lang, 'Como o modelo funciona', 'How the model works', 'Comment marche le modèle', 'Cómo funciona el modelo') },
        { to: '/track-record', label: L(lang, 'Histórico de previsões', 'Prediction record', 'Historique des pronostics', 'Historial de pronósticos') },
        { to: '/data', label: L(lang, 'Dados', 'Data', 'Données', 'Datos') },
      ],
    },
    {
      label: L(lang, 'Projeto', 'Project', 'Projet', 'Proyecto'),
      links: [
        { to: '/about', label: L(lang, 'Sobre o projeto', 'About the project', 'À propos du projet', 'Acerca del proyecto') },
        { to: INFO_PATHS.guide, label: L(lang, 'Guia', 'Guide', 'Guide', 'Guía') },
        { to: INFO_PATHS.contact, label: L(lang, 'Contato', 'Contact', 'Contact', 'Contacto') },
      ],
    },
  ]

  return (
    <footer className={`site-footer border-t-2 border-[var(--ink)] py-3 ${className}`}>
      <div className="grid grid-cols-[1fr_auto] items-center gap-y-2 xl:grid-cols-[auto_1fr_auto] xl:gap-x-6">
        <Link to="/" className="inline-flex min-h-11 w-fit items-center gap-1.5 font-display text-xl sm:text-2xl">
          <BrandMark className="size-6" />
          <span><span className="font-black">Vektor</span> <span className="font-medium">MMA</span></span>
        </Link>
        <div className="col-span-2 row-start-2 grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-x-4 sm:flex sm:flex-wrap sm:gap-x-6 xl:col-span-1 xl:row-start-1 xl:col-start-2 xl:justify-center">
          {groups.map(({ label, links }) => (
            <nav key={label} aria-label={label}>
              <ul className="text-sm font-medium sm:flex sm:flex-wrap sm:gap-x-6">
                {links.map((item) => (
                  <li key={item.to}><Link to={item.to} className={linkClass}>{item.label}</Link></li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <SocialLinks withGithub className="flex items-center [&_a]:min-w-8 sm:[&_a]:min-w-10" />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 border-t border-[var(--rule)] pt-2 text-xs text-[var(--muted)]">
        <p className="py-1">{L(lang, 'Projeto independente, sem afiliação às organizações cobertas.', 'Independent project, unaffiliated with the organizations covered.', 'Projet indépendant, sans affiliation aux organisations couvertes.', 'Proyecto independiente, sin afiliación a las organizaciones cubiertas.')}</p>
        {dataDate ? <p className="text-xs text-[var(--muted)]">{t('footer.dataUpTo', { date: dataDate, defaultValue: `Data up to ${dataDate}` })}</p> : null}
        <div className="flex flex-wrap items-center gap-x-4 sm:ml-auto">
          <Link to="/status" className={linkClass}>{L(lang,'Status dos dados','Data status','État des données','Estado de los datos')}</Link>
          <Link to={INFO_PATHS.privacy} className={linkClass}>{L(lang, 'Privacidade', 'Privacy', 'Confidentialité', 'Privacidad')}</Link>
          <Link to={INFO_PATHS.terms} className={linkClass}>{L(lang, 'Termos', 'Terms', 'Conditions', 'Términos')}</Link>
        </div>
      </div>
    </footer>
  )
}
