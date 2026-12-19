import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ExternalLink } from 'lucide-react'

import { L, langPath, uiLang } from '../i18n/lang'
import { CONTACT_EMAIL, infoPage, updatedLabel, type InfoLink, type InfoPageId } from '../shared/data/legal'

import { correctionLabel } from '../shared/components/DataLinks'

const EMAIL = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim() || CONTACT_EMAIL

function LinkItem({ link }: { link: InfoLink }) {
  const { i18n } = useTranslation()
  const className =
    'inline-flex items-center gap-1 text-[var(--text-main)] underline decoration-[var(--rule)] underline-offset-4 transition hover:decoration-[var(--ink)] focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]'
  if (link.href.startsWith('/')) {
    return (
      <Link to={link.href} className={className}>
        {link.label}
      </Link>
    )
  }
  const external = link.href.startsWith('http')
  return (
    <a href={link.href} className={className} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {link.label}
      {external ? (
        <>
          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
          <span className="sr-only">{L(i18n.language, '(abre em nova aba)', '(opens in a new tab)', '(s’ouvre dans un nouvel onglet)', '(se abre en una pestaña nueva)')}</span>
        </>
      ) : null}
    </a>
  )
}

/** Privacy policy, terms of use, contact and the reading guide: one layout, the text comes from shared/data/legal.ts. */
export function InfoPage({ id }: { id: InfoPageId }) {
  const { i18n } = useTranslation()
  const lang = uiLang(i18n.language)
  const page = infoPage(id, lang, EMAIL)
  const [params] = useSearchParams()
  const title = params.get('correction')?.replace(/\s+/g, ' ').trim().slice(0, 200)
  const path = params.get('page') ?? ''
  const correctionUrl = id === 'contact' && title && /^\/(?:events|athlete)\/[a-z0-9-]+$/.test(path)
    ? new URL(langPath(lang, path), 'https://www.vektormma.com').href
    : null
  const correctionEmail = correctionUrl ? new URLSearchParams({
    subject: `${correctionLabel(lang)} · ${title}`,
    body: `${correctionUrl}\n\n${L(lang, 'O que precisa ser corrigido?', 'What needs correcting?', 'Que faut-il corriger ?', '¿Qué hay que corregir?')}\n`,
  }).toString().replaceAll('+', '%20') : null

  return (
    <div className="reading-column max-w-[70ch] space-y-8">
      <header aria-labelledby={`${id}-title`}>
        <p className="text-[15px] font-bold text-[var(--muted)]">{page.eyebrow}</p>
        <h1 id={`${id}-title`} className="mt-1 text-[40px] leading-none sm:text-[52px]">
          {page.title}
        </h1>
        <p className="mt-3 text-lg leading-relaxed">{page.intro}</p>
        {id === 'privacy' || id === 'terms' ? <p className="mt-2 text-[15px] text-[var(--muted)]">{updatedLabel(lang)}</p> : null}
      </header>

      {id === 'privacy' && <section className="border-t border-[var(--rule)] pt-4">
        <h2 className="section-title">{L(lang,'Liga e avisos','League and alerts','Ligue et alertes','Liga y avisos')}</h2>
        <p className="mt-3 leading-7">{L(lang,
          'Os apelidos e palpites da liga local ficam neste navegador. Limpar os dados do site apaga a liga local. Se você optar pela liga online quando disponível, os palpites ficam associados à sua conta no servidor. A pontuação aparece com um código de jogador. Os avisos são opcionais e podem ser desativados na Central de MMA.',
          'Local league names and picks stay in this browser. Clearing site data deletes them. Joining the online league when available saves picks to your account on the server. Scores appear under a player code. Alerts are optional and can be disabled in the MMA hub.',
          'Pseudos et pronostics locaux restent dans ce navigateur. Effacer les données du site les supprime. La ligue en ligne, si disponible et choisie, enregistre vos pronostics sur le serveur avec votre compte. Les scores utilisent un code joueur. Désactivez les alertes facultatives dans le centre MMA.',
          'Los apodos y pronósticos locales permanecen en este navegador. Borrar los datos del sitio los elimina. Si eliges la liga en línea cuando esté disponible, se guardan los pronósticos con tu cuenta en el servidor. Los puntos se muestran con un código. Puedes desactivar las alertas opcionales en la Central de MMA.')}</p>
      </section>}
      {correctionEmail ? (
        <section className="rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-4 sm:p-6">
          <h2 className="section-title">{correctionLabel(lang)}</h2>
          <p className="mt-1 break-words">{title}</p>
          <div className="mt-3">
            <LinkItem link={{
              label: L(lang, 'Abrir e-mail de correção', 'Open correction email', 'Ouvrir l’e-mail de correction', 'Abrir correo de corrección'),
              href: `mailto:${EMAIL}?${correctionEmail}`,
            }} />
          </div>
        </section>
      ) : null}

      {page.sections.map((section, index) => (
        <section key={section.heading} className="border-t-[3px] border-[var(--ink)] pt-5" aria-labelledby={`${id}-s${index}`}>
          <h2 id={`${id}-s${index}`} className="section-title">
            {section.heading}
          </h2>
          <div className="mt-3 space-y-4 text-base leading-7 sm:text-[17px]">
            {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            {section.bullets ? (
              <ul className="list-disc space-y-2 pl-5">
                {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
              </ul>
            ) : null}
            {section.links ? (
              <ul className="space-y-1">
                {section.links.map((link) => (
                  <li key={link.href}>
                    <LinkItem link={link} />
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </section>
      ))}
    </div>
  )
}

export const Privacy = () => <InfoPage id="privacy" />
export const Terms = () => <InfoPage id="terms" />
export const Contact = () => <InfoPage id="contact" />
export const Guide = () => <InfoPage id="guide" />
