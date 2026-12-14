import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { INFO_PATHS } from '../data/legal'
import { BrandMark } from './BrandMark'
import { SocialLinks } from './SocialLinks'

const linkClass = 'inline-flex min-h-10 items-center underline-offset-4 hover:text-[var(--ink)] hover:underline'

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
    <footer className={`site-footer border-t border-[var(--rule)] pt-6 pb-3 sm:pt-8 ${className}`}>
      <div className="grid grid-cols-2 gap-5 sm:grid-cols-[1.2fr_1fr_0.8fr] sm:gap-8">
        <div className="col-span-2 flex flex-col items-start gap-1 sm:col-span-1">
          <Link to="/" className="inline-flex items-center gap-2 font-display text-2xl font-bold">
            <BrandMark className="h-7 w-7" />
            <span><span className="font-black">Vektor</span> <span className="font-medium">MMA</span></span>
          </Link>
          {dataDate ? <p className="text-xs text-[var(--muted)]">{t('footer.dataUpTo', { date: dataDate, defaultValue: `Data up to ${dataDate}` })}</p> : null}
          <SocialLinks withGithub className="-ml-2 flex items-center [&_a]:min-w-9" />
        </div>
        {groups.map(({ label, links }) => (
          <nav key={label} aria-label={label}>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider">{label}</p>
            <ul className="text-sm text-[var(--muted)]">
              {links.map((item) => (
                <li key={item.to}><Link to={item.to} className={linkClass}>{item.label}</Link></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-5 border-t border-[var(--rule)] pt-3 text-xs text-[var(--muted)]">
        <p className="py-1">{L(lang, 'Projeto independente, sem afiliação às organizações cobertas.', 'Independent project, unaffiliated with the organizations covered.', 'Projet indépendant, sans affiliation aux organisations couvertes.', 'Proyecto independiente, sin afiliación a las organizaciones cubiertas.')}</p>
        <div className="flex flex-wrap items-center gap-x-4">
          <Link to={INFO_PATHS.privacy} className={linkClass}>{L(lang, 'Privacidade', 'Privacy', 'Confidentialité', 'Privacidad')}</Link>
          <Link to={INFO_PATHS.terms} className={linkClass}>{L(lang, 'Termos', 'Terms', 'Conditions', 'Términos')}</Link>
        </div>
      </div>
    </footer>
  )
}
