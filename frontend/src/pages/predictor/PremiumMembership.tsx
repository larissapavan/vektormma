import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { INFO_PATHS } from '../../shared/data/legal'
import {
  getMembershipAccount,
  openMembershipBilling,
  setMembershipToken,
  submitMembershipCredentials,
  type MembershipAccount,
} from '../../shared/services/api'

const actionClass = 'ghost-action inline-flex min-h-11 items-center px-4'

export function PremiumMembership({ onAccessChange, billingReturn, showOffer, openAccount }: {
  onAccessChange: () => void
  billingReturn: string | null
  showOffer: boolean
  openAccount: boolean
}) {
  const { i18n: { language: lang } } = useTranslation()
  const [account, setAccount] = useState<MembershipAccount | null>(null)
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<'confirmation' | 'error' | null>(null)

  useEffect(() => {
    let current = true
    void getMembershipAccount().then((result) => {
      if (current) setAccount(result)
    }).catch(() => {
      if (current) setNotice('error')
    })
    return () => { current = false }
  }, [])

  async function updateAccount() {
    const next = await getMembershipAccount()
    setAccount(next)
    onAccessChange()
  }

  async function act(operation: () => Promise<void>) {
    setBusy(true)
    setNotice(null)
    try {
      await operation()
    } catch {
      setNotice('error')
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void act(async () => {
      await submitMembershipCredentials(mode, String(form.get('email')), String(form.get('password')))
      if (mode === 'sign-up') setNotice('confirmation')
      else await updateAccount()
    })
  }

  return (
    <details id="membership" open={billingReturn || openAccount ? true : undefined} className="scroll-mt-20 rounded-sm border border-[var(--rule)] bg-[var(--panel)] p-4 sm:p-5">
      <summary className="cursor-pointer font-bold">
        {account?.premium
          ? L(lang, 'Conta Premium', 'Premium account', 'Compte Premium', 'Cuenta Premium')
          : showOffer
            ? L(lang, 'Ver análise completa', 'Unlock the full analysis', 'Débloquer l’analyse complète', 'Ver el análisis completo')
            : L(lang, 'Conta e assinatura', 'Account and subscription', 'Compte et abonnement', 'Cuenta y suscripción')}
      </summary>
      <div className="mt-3 space-y-3 text-sm">
        {!account?.premium ? (
          <p>{L(lang, 'O plano mensal inclui análise completa, comparação de rounds, pesquisa histórica e exportação CSV.', 'The monthly plan includes full analysis, round comparisons, historical research and CSV export.', 'L’abonnement mensuel comprend l’analyse complète, la comparaison des rounds, la recherche historique et l’export CSV.', 'El plan mensual incluye el análisis completo, la comparación de asaltos, la investigación histórica y la exportación CSV.')}</p>
        ) : null}
        {account?.billing_available && !account.premium ? <p className="text-[var(--muted)]">
          {L(lang,
            'A assinatura é mensal e tem renovação automática. Confira o preço antes de pagar e cancele pela seção Gerenciar assinatura.',
            'The subscription renews monthly. Review the price before paying and cancel under Manage subscription.',
            'L’abonnement se renouvelle chaque mois. Vérifiez le prix avant de payer et résiliez depuis Gérer l’abonnement.',
            'La suscripción se renueva cada mes. Revisa el precio antes de pagar y cancela desde Gestionar suscripción.',
          )}
        </p> : null}
        <div className="flex flex-wrap gap-x-4">
          <Link className="underline underline-offset-4" to={INFO_PATHS.privacy}>
            {L(lang, 'Privacidade', 'Privacy', 'Confidentialité', 'Privacidad')}
          </Link>
          <Link className="underline underline-offset-4" to={INFO_PATHS.terms}>
            {L(lang, 'Termos de uso', 'Terms of use', 'Conditions d’utilisation', 'Términos de uso')}
          </Link>
        </div>
        {billingReturn === 'success' && !account?.premium ? (
          <div className="space-y-2">
            <p role="status">{L(lang, 'A ativação depende da confirmação do pagamento.', 'Activation depends on payment confirmation.', 'L’activation dépend de la confirmation du paiement.', 'La activación depende de la confirmación del pago.')}</p>
            <button type="button" className={actionClass} disabled={busy} onClick={() => void act(updateAccount)}>
              {L(lang, 'Atualizar status', 'Refresh status', 'Actualiser le statut', 'Actualizar estado')}
            </button>
          </div>
        ) : null}
        {notice === 'confirmation' ? <p role="status">{L(lang, 'Confirme seu e-mail para entrar.', 'Confirm your email to sign in.', 'Confirmez votre e-mail pour vous connecter.', 'Confirma tu correo para iniciar sesión.')}</p> : null}
        {notice === 'error' ? <p role="alert">{L(lang, 'A operação falhou. Confira os dados e tente novamente.', 'The request failed. Check your details and try again.', 'L’opération a échoué. Vérifiez vos informations et réessayez.', 'La operación falló. Revisa tus datos y vuelve a intentarlo.')}</p> : null}
        {account?.email ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="break-all">{account.email}</span>
            {!account.premium && account.billing_available ? (
              <button type="button" className={actionClass} disabled={busy} onClick={() => void act(() => openMembershipBilling('checkout'))}>
                {L(lang, 'Ver preço e assinar', 'See pricing and subscribe', 'Voir le prix et s’abonner', 'Ver precio y suscribirse')}
              </button>
            ) : null}
            {account.billing_portal ? (
              <button type="button" className={actionClass} disabled={busy} onClick={() => void act(() => openMembershipBilling('portal'))}>
                {L(lang, 'Gerenciar assinatura', 'Manage subscription', 'Gérer l’abonnement', 'Gestionar suscripción')}
              </button>
            ) : null}
            <button type="button" className={actionClass} disabled={busy} onClick={() => void act(async () => {
              setMembershipToken(null)
              setAccount({ ...account, email: null, premium: false, billing_portal: false })
              onAccessChange()
            })}>{L(lang, 'Sair', 'Sign out', 'Se déconnecter', 'Cerrar sesión')}</button>
          </div>
        ) : account?.accounts_available ? (
          <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1">
              {L(lang, 'E-mail', 'Email', 'E-mail', 'Correo electrónico')}
              <input name="email" required type="email" autoComplete="email" maxLength={254} className="min-h-11 rounded-sm border border-[var(--rule)] bg-[var(--mat)] px-3" />
            </label>
            <label className="grid gap-1">
              {L(lang, 'Senha', 'Password', 'Mot de passe', 'Contraseña')}
              <input key={mode} name="password" required type="password" minLength={8} maxLength={256} autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'} className="min-h-11 rounded-sm border border-[var(--rule)] bg-[var(--mat)] px-3" />
            </label>
            <button type="submit" className={actionClass} disabled={busy}>
              {mode === 'sign-in' ? L(lang, 'Entrar', 'Sign in', 'Se connecter', 'Iniciar sesión') : L(lang, 'Criar conta', 'Create account', 'Créer un compte', 'Crear cuenta')}
            </button>
            <button type="button" className={actionClass} disabled={busy} onClick={() => {
              setNotice(null)
              setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')
            }}>
              {mode === 'sign-in' ? L(lang, 'Criar conta', 'Create account', 'Créer un compte', 'Crear cuenta') : L(lang, 'Já tenho conta', 'I have an account', 'J’ai déjà un compte', 'Ya tengo cuenta')}
            </button>
          </form>
        ) : null}
        {account && !account.billing_available && !account.premium ? (
          <p role="status">{L(lang, 'Assinaturas indisponíveis no momento.', 'Subscriptions are currently unavailable.', 'Les abonnements sont actuellement indisponibles.', 'Las suscripciones no están disponibles por el momento.')}</p>
        ) : null}
      </div>
    </details>
  )
}
