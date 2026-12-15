// The same four languages as i18n/lang.ts. Declared here so the build script (vite.config.ts) can import this file alone.
type UiLang = 'pt' | 'en' | 'fr' | 'es'
type ByLang<T = string> = Record<UiLang, T>

/**
 * The text pages that need no data from the API: privacy policy, terms of use, contact and the reading guide.
 *
 * They live here, as plain data, so that the page the visitor sees (pages/InfoPage.tsx) and the HTML the build writes
 * into each route's file for crawlers (the seoPages plugin in vite.config.ts) come from one text. Every language is
 * written out in full; nothing falls back to another language.
 */

export type InfoPageId = 'privacy' | 'terms' | 'contact' | 'guide'

export interface InfoLink {
  label: string
  href: string
}

export interface InfoSection {
  heading: string
  paragraphs?: string[]
  bullets?: string[]
  links?: InfoLink[]
}

export interface InfoPage {
  eyebrow: string
  title: string
  intro: string
  sections: InfoSection[]
}

export const INFO_PATHS: Record<InfoPageId, string> = {
  privacy: '/privacy',
  terms: '/terms',
  contact: '/contact',
  guide: '/guide',
}

const UPDATED_LABEL: ByLang = {
  pt: 'Última atualização: 11 de dezembro de 2026',
  en: 'Last updated: December 11, 2026',
  fr: 'Dernière mise à jour : 11 décembre 2026',
  es: 'Última actualización: 11 de diciembre de 2026',
}

/** The public address of the site; VITE_CONTACT_EMAIL (set on Vercel) overrides it at build time. */
export const CONTACT_EMAIL = 'vektormma@gmail.com'

export const GITHUB_REPOSITORY = 'https://github.com/larissapavan/vektormma'

const CHANNELS: InfoLink[] = [
  { label: 'GitHub', href: GITHUB_REPOSITORY },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/larissacpavan/' },
  { label: 'Instagram: @vektormma', href: 'https://www.instagram.com/vektormma' },
  { label: 'YouTube: @Vektor-MMA', href: 'https://www.youtube.com/@Vektor-MMA' },
  { label: 'TikTok: @vektormma', href: 'https://www.tiktok.com/@vektormma' },
]

const PRIVACY: ByLang<InfoPage> = {
  pt: {
    eyebrow: 'Transparência',
    title: 'Política de Privacidade',
    intro: 'Saiba quais dados o Vektor MMA usa e como exercer seus direitos.',
    sections: [
      {
        heading: 'Responsável e contato',
        paragraphs: [
          'Larissa Pavan, no Brasil, é a responsável pelo tratamento de dados do Vektor MMA. Use a página de contato para dúvidas, solicitações de privacidade e pedidos de exclusão.',
        ],
        links: [{ label: 'Contato', href: INFO_PATHS.contact }],
      },
      {
        heading: 'Visitas, conta e pagamento',
        paragraphs: [
          'A agenda e os resultados podem ser consultados sem conta. Quando ativado, o Vercel Speed Insights mede o carregamento, a estabilidade visual e o tempo de resposta das páginas. Vercel e Railway processam dados técnicos, como IP, requisição e horário, para hospedar o serviço, diagnosticar falhas e evitar abuso. O simulador recebe os nomes dos atletas selecionados. Quando habilitado, o Vercel Web Analytics mede visitas e interações sem cookies de publicidade. O Vektor remove parâmetros e fragmentos do endereço enviado à ferramenta.',
          'Quando você cria uma conta, o Supabase Auth trata seu e-mail e suas credenciais. O Vektor guarda o identificador e o e-mail da conta, os favoritos sincronizados, os cards seguidos e os dados de referência necessários para avisos.',
          'Quando você assina, o Stripe processa os dados de pagamento e recebe o e-mail da conta. O Vektor guarda identificadores do cliente e do checkout, o estado da assinatura e registros administrativos de acesso. Os números completos do cartão são coletados no Stripe Checkout.',
        ],
      },
      {
        heading: 'Armazenamento no navegador',
        paragraphs: [
          'O navegador guarda preferências como idioma, tema e spoilers, além de favoritos locais e progresso do jogo. O token de acesso fica no armazenamento da sessão. Você pode sair da conta ou limpar os dados do site no navegador. Para apagar dados sincronizados, solicite a exclusão pelo contato.',
        ],
      },
      {
        heading: 'Finalidades, bases legais e fornecedores',
        paragraphs: [
          'Quando aplicável, usamos dados para prestar o serviço solicitado ou executar o contrato da conta e da assinatura, cumprir obrigações legais e atender a interesses legítimos, como segurança, diagnóstico e melhoria do serviço, respeitando seus direitos. Quando a lei exigir consentimento, o tratamento correspondente depende da sua escolha.',
          'Vercel, Railway, Supabase e Stripe podem tratar dados fora do país onde você mora. Quando exigido, as transferências precisam se apoiar em mecanismos reconhecidos pela legislação aplicável, como decisões de adequação ou cláusulas contratuais aprovadas. Você pode solicitar detalhes pelo contato.',
        ],
      },
      {
        heading: 'Retenção e direitos',
        paragraphs: [
          'Dados de conta e preferências sincronizadas são usados enquanto necessários para a conta e seus recursos. Alguns registros podem ser mantidos depois do encerramento para cumprir obrigações legais, resolver disputas, evitar fraude ou manter a segurança. Os prazos variam conforme o dado e a finalidade.',
          'Conforme a lei aplicável, você pode pedir confirmação e acesso, correção, exclusão, portabilidade, restrição, oposição e revisão do tratamento, além de retirar o consentimento quando ele for a base usada. Você também pode reclamar perante a autoridade competente. Envie pedidos pela página de contato. Podemos verificar sua identidade para proteger a conta.',
        ],
        links: [{ label: 'Contato', href: INFO_PATHS.contact }],
      },
      {
        heading: 'Crianças',
        paragraphs: [
          'O Vektor MMA é destinado ao público geral. Se você acredita que uma criança forneceu dados sem a autorização exigida pela legislação aplicável, entre em contato.',
        ],
      },
    ],
  },
  en: {
    eyebrow: 'Transparency',
    title: 'Privacy Policy',
    intro: 'Learn what data Vektor MMA uses and how to exercise your privacy rights.',
    sections: [
      {
        heading: 'Controller and contact',
        paragraphs: [
          'Larissa Pavan, based in Brazil, is responsible for Vektor MMA’s data processing. Use the contact page for privacy questions, requests and account deletion.',
        ],
        links: [{ label: 'Contact', href: INFO_PATHS.contact }],
      },
      {
        heading: 'Visits, accounts and payments',
        paragraphs: [
          'You can browse schedules and results without an account. When enabled, Vercel Speed Insights measures page load times, visual stability and responsiveness. Vercel and Railway process technical data such as IP address, request and time to host the service, troubleshoot and prevent abuse. The simulator receives the selected fighters’ names. When enabled, Vercel Web Analytics measures visits and interactions without advertising cookies. Vektor strips query parameters and fragments from the page address sent to it.',
          'When you create an account, Supabase Auth processes your email and credentials. Vektor stores your account ID and email, synced favorites, followed cards and the reference data needed for alerts.',
          'When you subscribe, Stripe processes payment information and receives your account email. Vektor stores customer and checkout identifiers, subscription status and administrative access records. Full card numbers are collected through Stripe Checkout.',
        ],
      },
      {
        heading: 'Browser storage',
        paragraphs: [
          'Your browser stores preferences such as language, theme and spoilers, along with local favorites and game progress. The access token is kept in session storage. You can sign out or clear site data in your browser. To delete synced data, contact us.',
        ],
      },
      {
        heading: 'Purposes, legal bases and providers',
        paragraphs: [
          'Where applicable, we process data to provide requested services or perform the account or subscription contract, meet legal obligations and pursue legitimate interests such as security, troubleshooting and improving the service, subject to your rights. Where consent is required, processing depends on your choice.',
          'Vercel, Railway, Supabase and Stripe may process data outside your country. Where required, transfers must rely on safeguards recognized by applicable law, such as adequacy decisions or approved contractual clauses. You can request details through the contact page.',
        ],
      },
      {
        heading: 'Retention and rights',
        paragraphs: [
          'Account data and synced preferences are used for as long as needed to provide the account and its features. Certain records may be retained after closure for legal obligations, disputes, fraud prevention or security. Retention varies by data and purpose.',
          'Depending on applicable law, you may request confirmation and access, correction, deletion, portability, restriction, objection or review. You may withdraw consent when it is the basis for processing and complain to the relevant authority. Use the contact page to submit a request. We may verify your identity to protect your account.',
        ],
        links: [{ label: 'Contact', href: INFO_PATHS.contact }],
      },
      {
        heading: 'Children',
        paragraphs: [
          'Vektor MMA is intended for a general audience. Please contact us if you believe a child has provided information without authorization required by applicable law.',
        ],
      },
    ],
  },
  fr: {
    eyebrow: 'Transparence',
    title: 'Politique de confidentialité',
    intro: 'Découvrez quelles données Vektor MMA utilise et comment exercer vos droits.',
    sections: [
      {
        heading: 'Responsable et contact',
        paragraphs: [
          'Larissa Pavan, au Brésil, est responsable du traitement des données de Vektor MMA. Utilisez la page de contact pour toute question, demande ou suppression de compte.',
        ],
        links: [{ label: 'Contact', href: INFO_PATHS.contact }],
      },
      {
        heading: 'Visites, comptes et paiements',
        paragraphs: [
          'Le calendrier et les résultats sont accessibles sans compte. Lorsque le service est activé, Vercel Speed Insights mesure le temps de chargement, la stabilité visuelle et la réactivité des pages. Vercel et Railway traitent des données techniques, dont l’adresse IP, la requête et son heure, pour héberger le service, diagnostiquer les pannes et prévenir les abus. Le simulateur reçoit le nom des combattants choisis. Lorsqu’il est activé, Vercel Web Analytics mesure les visites et les interactions sans cookies publicitaires. Vektor retire les paramètres et fragments de l’adresse envoyée à l’outil.',
          'Lors de la création d’un compte, Supabase Auth traite l’adresse e-mail et les identifiants de connexion. Vektor conserve l’identifiant du compte et l’e-mail, les favoris synchronisés, les cartes suivies et les données nécessaires aux alertes.',
          'Lors d’un abonnement, Stripe traite les données de paiement et reçoit l’e-mail du compte. Vektor conserve les identifiants du client et du paiement, l’état de l’abonnement et des traces administratives d’accès. Les numéros de carte complets sont collectés dans Stripe Checkout.',
        ],
      },
      {
        heading: 'Stockage dans le navigateur',
        paragraphs: [
          'Le navigateur conserve la langue, le thème, le réglage des spoilers, les favoris locaux et la progression du jeu. Le jeton d’accès reste dans le stockage de session. Vous pouvez vous déconnecter ou effacer les données du site dans le navigateur. Pour supprimer les données synchronisées, contactez-nous.',
        ],
      },
      {
        heading: 'Finalités, bases juridiques et prestataires',
        paragraphs: [
          'Selon la loi applicable, les données servent à fournir le service demandé ou à exécuter le contrat du compte ou de l’abonnement, à respecter des obligations légales et à poursuivre des intérêts légitimes tels que la sécurité, le diagnostic et l’amélioration, dans le respect de vos droits. Si le consentement est requis, le traitement dépend de votre choix.',
          'Vercel, Railway, Supabase et Stripe peuvent traiter des données hors de votre pays. Quand la loi l’exige, les transferts doivent reposer sur des garanties reconnues, comme des décisions d’adéquation ou des clauses contractuelles approuvées. Demandez des précisions via la page de contact.',
        ],
      },
      {
        heading: 'Conservation et droits',
        paragraphs: [
          'Les données du compte et les préférences synchronisées sont utilisées aussi longtemps que nécessaire au service. Certains éléments peuvent être conservés après la fermeture pour des obligations légales, des litiges, la prévention de la fraude ou la sécurité. La durée varie selon la donnée et la finalité.',
          'Selon la loi applicable, vous pouvez demander confirmation, accès, rectification, effacement, portabilité, limitation ou réexamen, et vous opposer au traitement. Vous pouvez retirer votre consentement lorsqu’il fonde le traitement et saisir l’autorité compétente. Utilisez la page de contact. Nous pouvons vérifier votre identité pour protéger votre compte.',
        ],
        links: [{ label: 'Contact', href: INFO_PATHS.contact }],
      },
      {
        heading: 'Enfants',
        paragraphs: [
          'Vektor MMA s’adresse au grand public. Contactez-nous si vous pensez qu’un enfant a fourni des informations sans l’autorisation requise par la loi applicable.',
        ],
      },
    ],
  },
  es: {
    eyebrow: 'Transparencia',
    title: 'Política de Privacidad',
    intro: 'Conoce qué datos usa Vektor MMA y cómo ejercer tus derechos de privacidad.',
    sections: [
      {
        heading: 'Responsable y contacto',
        paragraphs: [
          'Larissa Pavan, en Brasil, es responsable del tratamiento de datos de Vektor MMA. Usa la página de contacto para consultas, solicitudes de privacidad y eliminación de la cuenta.',
        ],
        links: [{ label: 'Contacto', href: INFO_PATHS.contact }],
      },
      {
        heading: 'Visitas, cuentas y pagos',
        paragraphs: [
          'Puedes consultar el calendario y los resultados sin cuenta. Cuando está activo, Vercel Speed Insights mide el tiempo de carga, la estabilidad visual y la capacidad de respuesta de las páginas. Vercel y Railway procesan datos técnicos como la dirección IP, la solicitud y su hora para alojar el servicio, diagnosticar fallos y evitar abusos. El simulador recibe los nombres de los peleadores elegidos. Cuando está habilitado, Vercel Web Analytics mide visitas e interacciones sin cookies publicitarias. Vektor elimina los parámetros y fragmentos de la dirección que envía a la herramienta.',
          'Al crear una cuenta, Supabase Auth procesa el correo y las credenciales. Vektor guarda el identificador y el correo de la cuenta, los favoritos sincronizados, las carteleras seguidas y los datos de referencia para alertas.',
          'Al suscribirte, Stripe procesa los datos de pago y recibe el correo de la cuenta. Vektor guarda los identificadores del cliente y del pago, el estado de la suscripción y registros administrativos de acceso. El número completo de la tarjeta se recoge en Stripe Checkout.',
        ],
      },
      {
        heading: 'Almacenamiento en el navegador',
        paragraphs: [
          'Tu navegador guarda preferencias de idioma, tema y spoilers, favoritos locales y progreso del juego. El token de acceso queda en el almacenamiento de sesión. Puedes cerrar sesión o borrar los datos del sitio en el navegador. Para borrar los datos sincronizados, contáctanos.',
        ],
      },
      {
        heading: 'Finalidades, bases legales y proveedores',
        paragraphs: [
          'Cuando corresponda, el tratamiento permite prestar el servicio solicitado o ejecutar el contrato de cuenta o suscripción, cumplir obligaciones legales y atender intereses legítimos como seguridad, diagnóstico y mejora, respetando tus derechos. Cuando se requiere consentimiento, el tratamiento depende de tu elección.',
          'Vercel, Railway, Supabase y Stripe pueden procesar datos fuera de tu país. Cuando sea obligatorio, las transferencias deben contar con mecanismos reconocidos por la ley, como decisiones de adecuación o cláusulas contractuales aprobadas. Puedes pedir detalles a través de la página de contacto.',
        ],
      },
      {
        heading: 'Conservación y derechos',
        paragraphs: [
          'Los datos de cuenta y las preferencias sincronizadas se usan mientras sean necesarios para el servicio. Algunos registros pueden mantenerse después del cierre para obligaciones legales, disputas, prevención de fraude o seguridad. El plazo depende del dato y la finalidad.',
          'Según la ley aplicable, puedes pedir confirmación, acceso, corrección, eliminación, portabilidad, restricción o revisión y oponerte al tratamiento. Puedes retirar tu consentimiento cuando sea la base del tratamiento y reclamar ante la autoridad competente. Usa la página de contacto. Podemos verificar tu identidad para proteger tu cuenta.',
        ],
        links: [{ label: 'Contacto', href: INFO_PATHS.contact }],
      },
      {
        heading: 'Menores',
        paragraphs: [
          'Vektor MMA está dirigido al público general. Contáctanos si crees que un menor facilitó datos sin la autorización que exige la ley aplicable.',
        ],
      },
    ],
  },
}

const TERMS: ByLang<InfoPage> = {
  pt: {
    eyebrow: 'Regras do site',
    title: 'Termos de Uso',
    intro: 'Ao usar o Vektor MMA, você concorda com as regras abaixo. Elas são curtas de propósito.',
    sections: [
      {
        heading: 'O que é o site',
        paragraphs: [
          'O Vektor MMA reúne previsões de vitória para o UFC e dados de eventos e atletas do UFC, da PFL, do ONE Championship e do acervo do Bellator, além de perfis de atletas e resultados de eventos de RIZIN Fighting Federation, KSW, Legacy Fighting Alliance (LFA), Cage Warriors, OKTAGON MMA, Jungle Fight e Invicta FC. É um projeto pessoal, independente, feito para estudo e entretenimento. Não é um produto oficial nem é afiliado, patrocinado ou aprovado por nenhuma dessas organizações.',
        ],
      },
      {
        heading: 'Contas e assinaturas Premium',
        paragraphs: [
          'A consulta pública é grátis. Quando o Premium estiver disponível, o checkout do Stripe mostra o preço, a moeda, a periodicidade, os impostos aplicáveis e as condições da oferta antes da contratação. A assinatura mensal é renovada e cobrada automaticamente até o cancelamento.',
          'Use Gerenciar assinatura na sua conta para cancelar antes da próxima cobrança. Ao cancelar a renovação, o acesso permanece até o fim do período pago, salvo quando houver encerramento imediato ou reembolso aplicável. Se o portal estiver indisponível, use a página de contato.',
          'Pedidos de reembolso, desistência ou cobrança incorreta podem ser enviados pela página de contato. Aplicam-se os direitos obrigatórios de consumidor do seu mercado, incluindo direito de arrependimento quando previsto. O cancelamento da renovação e um pedido de reembolso são ações distintas.',
        ],
        links: [{ label: 'Contato', href: INFO_PATHS.contact }],
      },
      {
        heading: 'Previsões não são conselho nem garantia',
        paragraphs: [
          'As previsões são estimativas estatísticas geradas por um modelo de aprendizado de máquina a partir de lutas passadas. Elas erram, e lutas têm resultados surpreendentes. Nada aqui é recomendação de aposta, de investimento ou de qualquer decisão financeira, e eu não me responsabilizo por decisões tomadas com base nelas.',
        ],
      },
      {
        heading: 'Precisão dos dados',
        paragraphs: [
          'Os dados vêm de fontes públicas e são atualizados por rotinas automáticas, então podem conter erros, atrasos ou lacunas. Se encontrar algo errado, avise pela página de contato; eu confiro e corrijo.',
        ],
      },
      {
        heading: 'Marcas, imagens e direitos autorais',
        paragraphs: [
          'Os nomes de lutadores, eventos e organizações, os logotipos e as fotos pertencem aos seus donos e aparecem aqui apenas para identificar e informar. O código, o modelo, os textos e a análise do site são de autoria do projeto.',
          'Se você é titular de direitos sobre uma imagem ou um texto e quer que ele seja removido, escreva pela página de contato indicando a página e o material; a remoção é feita sem demora.',
        ],
      },
      {
        heading: 'Uso aceitável',
        bullets: [
          'Use o site para consulta pessoal. Não é permitido sobrecarregar a API, contornar os limites de uso nem copiar o conteúdo em massa com robôs.',
          'Não use o site para fins ilegais nem para tentar acessar o que não é público.',
        ],
      },
      {
        heading: 'Anúncios e links de terceiros',
        paragraphs: [
          'O site pode exibir anúncios e links para outros sites. Eu não controlo nem sou responsável pelo conteúdo, pelos produtos ou pelas práticas de anunciantes e de sites externos.',
        ],
      },
      {
        heading: 'Limitação de responsabilidade',
        paragraphs: [
          'O site é oferecido como está, sem garantia de disponibilidade contínua nem de ausência de erros. Na extensão permitida em lei, não respondo por perdas decorrentes do uso do site.',
        ],
      },
      {
        heading: 'Lei aplicável e mudanças',
        paragraphs: [
          'Estes termos seguem as leis do Brasil, preservados os direitos obrigatórios do consumidor previstos na legislação aplicável. Mudanças que afetem uma assinatura serão comunicadas conforme a lei.',
        ],
      },
    ],
  },
  en: {
    eyebrow: 'Site rules',
    title: 'Terms of Use',
    intro: 'By using Vektor MMA you agree to the rules below. They are short on purpose.',
    sections: [
      {
        heading: 'What the site is',
        paragraphs: [
          'Vektor MMA gathers UFC win predictions and event and fighter data for the UFC, PFL, ONE Championship and the Bellator archive, plus fighter profiles and event results from RIZIN Fighting Federation, KSW, Legacy Fighting Alliance (LFA), Cage Warriors, OKTAGON MMA, Jungle Fight and Invicta FC. It is an independent personal project, made for learning and entertainment. It is not an official product and is not affiliated with, sponsored by or endorsed by any of those organizations.',
        ],
      },
      {
        heading: 'Accounts and Premium subscriptions',
        paragraphs: [
          'Public browsing is free. When Premium is available, Stripe Checkout displays the price, currency, billing interval, applicable taxes and offer terms before purchase. Monthly subscriptions renew and are charged automatically until canceled.',
          'Use Manage subscription in your account to cancel before the next charge. Canceling renewal leaves access in place through the paid period, except when immediate termination or a refund applies. If the portal is unavailable, use the contact page.',
          'For refunds, withdrawal or billing errors, use the contact page. Mandatory consumer rights in your market apply, including any applicable right of withdrawal. Canceling renewal and requesting a refund are separate actions.',
        ],
        links: [{ label: 'Contact', href: INFO_PATHS.contact }],
      },
      {
        heading: 'Predictions are not advice or a guarantee',
        paragraphs: [
          'The predictions are statistical estimates produced by a machine-learning model from past fights. They are wrong at times, and fights produce surprises. Nothing here is a recommendation to bet, invest or make any financial decision, and I am not responsible for decisions made on the strength of them.',
        ],
      },
      {
        heading: 'Accuracy of the data',
        paragraphs: [
          'The data comes from public sources and is refreshed by automated jobs, so it can contain mistakes, delays or gaps. If you find something wrong, tell me through the contact page; I check and fix it.',
        ],
      },
      {
        heading: 'Trademarks, images and copyright',
        paragraphs: [
          'The names of fighters, events and organizations, the logos and the photos belong to their owners and appear here only to identify and inform. The site’s code, model, texts and analysis are the project’s own work.',
          'If you hold the rights to an image or a text and want it removed, write through the contact page naming the page and the material; it will be removed without delay.',
        ],
      },
      {
        heading: 'Acceptable use',
        bullets: [
          'Use the site for personal reference. Overloading the API, getting around the usage limits and copying the content in bulk with bots are not allowed.',
          'Do not use the site for anything illegal or to try to reach what is not public.',
        ],
      },
      {
        heading: 'Ads and third-party links',
        paragraphs: [
          'The site may show ads and links to other sites. I do not control, and am not responsible for, the content, products or practices of advertisers and external sites.',
        ],
      },
      {
        heading: 'Limitation of liability',
        paragraphs: [
          'The site is provided as it is, with no guarantee of continuous availability or of being free from errors. To the extent the law allows, I am not liable for losses arising from use of the site.',
        ],
      },
      {
        heading: 'Governing law and changes',
        paragraphs: [
          'Brazilian law governs these terms, subject to mandatory consumer protections under applicable law. Changes affecting a subscription will be communicated as required by law.',
        ],
      },
    ],
  },
  fr: {
    eyebrow: 'Règles du site',
    title: 'Conditions d’utilisation',
    intro: 'En utilisant Vektor MMA, vous acceptez les règles ci-dessous. Elles sont courtes volontairement.',
    sections: [
      {
        heading: 'Ce qu’est le site',
        paragraphs: [
          'Vektor MMA rassemble des pronostics pour l’UFC et des données sur les combats et les athlètes de l’UFC, de la PFL, de ONE Championship et des archives du Bellator, ainsi que des profils de combattants et des résultats d’événements de RIZIN Fighting Federation, KSW, Legacy Fighting Alliance (LFA), Cage Warriors, OKTAGON MMA, Jungle Fight et Invicta FC. C’est un projet personnel indépendant, conçu pour apprendre et se divertir. Ce n’est pas un produit officiel et il n’est ni affilié, ni parrainé, ni approuvé par ces organisations.',
        ],
      },
      {
        heading: 'Comptes et abonnements Premium',
        paragraphs: [
          'La consultation publique est gratuite. Lorsque le Premium est disponible, Stripe Checkout affiche le prix, la devise, la périodicité, les taxes applicables et les conditions de l’offre avant l’achat. L’abonnement mensuel se renouvelle et est facturé automatiquement jusqu’à sa résiliation.',
          'Utilisez Gérer l’abonnement dans votre compte pour annuler le renouvellement avant le prochain prélèvement. L’accès reste disponible jusqu’à la fin de la période payée, sauf si une résiliation immédiate ou un remboursement s’applique. En cas d’indisponibilité du portail, utilisez la page de contact.',
          'Utilisez la page de contact pour les remboursements, la rétractation ou les erreurs de facturation. Les protections impératives des consommateurs s’appliquent, y compris le droit de rétractation lorsqu’il est prévu. Résilier le renouvellement et demander un remboursement sont deux démarches distinctes.',
        ],
        links: [{ label: 'Contact', href: INFO_PATHS.contact }],
      },
      {
        heading: 'Les prévisions ne sont ni un conseil ni une garantie',
        paragraphs: [
          'Les prévisions sont des estimations statistiques produites par un modèle d’apprentissage automatique à partir de combats passés. Elles se trompent parfois, et les combats réservent des surprises. Rien ici n’est une recommandation de pari, d’investissement ou de décision financière, et je ne suis pas responsable des décisions prises sur leur base.',
        ],
      },
      {
        heading: 'Exactitude des données',
        paragraphs: [
          'Les données proviennent de sources publiques et sont actualisées par des tâches automatiques ; elles peuvent donc contenir des erreurs, des retards ou des lacunes. Si vous voyez une erreur, signalez-la via la page de contact ; je vérifie et corrige.',
        ],
      },
      {
        heading: 'Marques, images et droit d’auteur',
        paragraphs: [
          'Les noms des combattants, des événements et des organisations, les logos et les photos appartiennent à leurs propriétaires et ne figurent ici que pour identifier et informer. Le code, le modèle, les textes et l’analyse du site sont l’œuvre du projet.',
          'Si vous détenez les droits sur une image ou un texte et souhaitez le faire retirer, écrivez via la page de contact en indiquant la page et le contenu ; le retrait est effectué sans délai.',
        ],
      },
      {
        heading: 'Utilisation acceptable',
        bullets: [
          'Utilisez le site pour une consultation personnelle. Il est interdit de surcharger l’API, de contourner les limites d’usage ou de copier le contenu en masse avec des robots.',
          'N’utilisez pas le site à des fins illégales ni pour tenter d’accéder à ce qui n’est pas public.',
        ],
      },
      {
        heading: 'Publicité et liens tiers',
        paragraphs: [
          'Le site peut afficher des annonces et des liens vers d’autres sites. Je ne contrôle pas, et ne suis pas responsable, du contenu, des produits ou des pratiques des annonceurs et des sites externes.',
        ],
      },
      {
        heading: 'Limitation de responsabilité',
        paragraphs: [
          'Le site est fourni tel quel, sans garantie de disponibilité continue ni d’absence d’erreurs. Dans la mesure permise par la loi, je ne réponds pas des pertes liées à l’utilisation du site.',
        ],
      },
      {
        heading: 'Droit applicable et modifications',
        paragraphs: [
          'Ces conditions sont régies par le droit brésilien, sous réserve des dispositions impératives applicables aux consommateurs. Les changements affectant un abonnement sont communiqués conformément à la loi.',
        ],
      },
    ],
  },
  es: {
    eyebrow: 'Reglas del sitio',
    title: 'Términos de uso',
    intro: 'Al usar Vektor MMA aceptas las reglas de abajo. Son breves a propósito.',
    sections: [
      {
        heading: 'Qué es el sitio',
        paragraphs: [
          'Vektor MMA reúne pronósticos de victoria para UFC y datos de eventos y atletas de UFC, PFL, ONE Championship y el archivo de Bellator, además de perfiles de peleadores y resultados de eventos de RIZIN Fighting Federation, KSW, Legacy Fighting Alliance (LFA), Cage Warriors, OKTAGON MMA, Jungle Fight e Invicta FC. Es un proyecto personal e independiente, hecho para aprender y entretener. No es un producto oficial ni está afiliado, patrocinado o aprobado por ninguna de esas organizaciones.',
        ],
      },
      {
        heading: 'Cuentas y suscripciones Premium',
        paragraphs: [
          'La consulta pública es gratis. Cuando Premium esté disponible, Stripe Checkout muestra el precio, la moneda, la periodicidad, los impuestos aplicables y las condiciones antes de comprar. La suscripción mensual se renueva y cobra automáticamente hasta su cancelación.',
          'Usa Gestionar suscripción en tu cuenta para cancelar antes del próximo cobro. Al cancelar la renovación, el acceso continúa hasta el final del periodo pagado, salvo que corresponda la terminación inmediata o un reembolso. Si el portal no está disponible, usa la página de contacto.',
          'Usa la página de contacto para solicitar reembolsos, ejercer el desistimiento o señalar errores de cobro. Se aplican los derechos obligatorios de los consumidores en tu mercado, incluido el desistimiento cuando corresponda. Cancelar la renovación y solicitar un reembolso son acciones distintas.',
        ],
        links: [{ label: 'Contacto', href: INFO_PATHS.contact }],
      },
      {
        heading: 'Los pronósticos no son consejo ni garantía',
        paragraphs: [
          'Los pronósticos son estimaciones estadísticas producidas por un modelo de aprendizaje automático a partir de peleas pasadas. A veces fallan, y las peleas dan sorpresas. Nada aquí es una recomendación para apostar, invertir o tomar una decisión financiera, y no me hago responsable de las decisiones tomadas con base en ellos.',
        ],
      },
      {
        heading: 'Exactitud de los datos',
        paragraphs: [
          'Los datos vienen de fuentes públicas y se actualizan con procesos automáticos, así que pueden tener errores, retrasos o vacíos. Si encuentras algo incorrecto, avísame por la página de contacto; lo reviso y lo corrijo.',
        ],
      },
      {
        heading: 'Marcas, imágenes y derechos de autor',
        paragraphs: [
          'Los nombres de peleadores, eventos y organizaciones, los logotipos y las fotos pertenecen a sus dueños y aparecen aquí solo para identificar e informar. El código, el modelo, los textos y el análisis del sitio son obra del proyecto.',
          'Si eres titular de los derechos de una imagen o de un texto y quieres que se retire, escribe por la página de contacto indicando la página y el material; se retira sin demora.',
        ],
      },
      {
        heading: 'Uso aceptable',
        bullets: [
          'Usa el sitio para consulta personal. No se permite sobrecargar la API, eludir los límites de uso ni copiar el contenido en masa con bots.',
          'No uses el sitio para nada ilegal ni para intentar acceder a lo que no es público.',
        ],
      },
      {
        heading: 'Anuncios y enlaces de terceros',
        paragraphs: [
          'El sitio puede mostrar anuncios y enlaces a otros sitios. No controlo ni soy responsable del contenido, los productos o las prácticas de anunciantes y sitios externos.',
        ],
      },
      {
        heading: 'Limitación de responsabilidad',
        paragraphs: [
          'El sitio se ofrece tal como está, sin garantía de disponibilidad continua ni de ausencia de errores. En la medida que la ley lo permita, no respondo por pérdidas derivadas del uso del sitio.',
        ],
      },
      {
        heading: 'Ley aplicable y cambios',
        paragraphs: [
          'Estos términos se rigen por las leyes de Brasil, respetando las protecciones obligatorias del consumidor. Los cambios que afecten una suscripción se comunicarán según lo exija la ley.',
        ],
      },
    ],
  },
}

const CONTACT: ByLang<InfoPage> = {
  pt: {
    eyebrow: 'Fale conosco',
    title: 'Contato',
    intro: 'Achou um erro nos dados, tem uma sugestão ou precisa falar sobre privacidade ou direitos autorais? Escreva. Eu leio todas as mensagens.',
    sections: [
      {
        heading: 'Sobre o que escrever',
        bullets: [
          'Correção de dados: um cartel, um resultado, um evento ou um perfil que esteja errado.',
          'Sugestões e dúvidas sobre o modelo de previsão e sobre como ler as probabilidades.',
          'Pedido de remoção de imagem ou texto, se você é titular dos direitos.',
          'Privacidade: qualquer pedido ligado à Política de Privacidade.',
          'Parcerias, imprensa e outros assuntos.',
        ],
      },
      {
        heading: 'Onde me encontrar',
        paragraphs: ['O jeito mais rápido de reportar um erro é abrir um pedido (issue) no repositório do projeto no GitHub. Para o resto, use qualquer um dos canais abaixo.'],
        links: CHANNELS,
      },
      {
        heading: 'Quando você recebe a resposta',
        paragraphs: ['O Vektor MMA é um projeto pessoal, tocado por uma pessoa só. Eu respondo assim que consigo, e pedidos de remoção e de privacidade têm prioridade.'],
      },
    ],
  },
  en: {
    eyebrow: 'Get in touch',
    title: 'Contact',
    intro: 'Found a mistake in the data, have a suggestion, or need to talk about privacy or copyright? Write to me. I read every message.',
    sections: [
      {
        heading: 'What to write about',
        bullets: [
          'Data corrections: a record, a result, an event or a profile that is wrong.',
          'Suggestions and questions about the prediction model and how to read the probabilities.',
          'A request to remove an image or text, if you hold the rights.',
          'Privacy: any request tied to the Privacy Policy.',
          'Partnerships, press and anything else.',
        ],
      },
      {
        heading: 'Where to find me',
        paragraphs: ['The quickest way to report a mistake is to open an issue in the project’s repository on GitHub. For everything else, use any of the channels below.'],
        links: CHANNELS,
      },
      {
        heading: 'When you get an answer',
        paragraphs: ['Vektor MMA is a personal project run by one person. I answer as soon as I can, and removal and privacy requests come first.'],
      },
    ],
  },
  fr: {
    eyebrow: 'Nous écrire',
    title: 'Contact',
    intro: 'Vous avez trouvé une erreur dans les données, vous avez une suggestion ou vous voulez parler de confidentialité ou de droit d’auteur ? Écrivez-moi. Je lis tous les messages.',
    sections: [
      {
        heading: 'De quoi écrire',
        bullets: [
          'Correction de données : un palmarès, un résultat, un événement ou un profil erroné.',
          'Suggestions et questions sur le modèle de prévision et sur la lecture des probabilités.',
          'Demande de retrait d’une image ou d’un texte, si vous détenez les droits.',
          'Confidentialité : toute demande liée à la Politique de confidentialité.',
          'Partenariats, presse et autres sujets.',
        ],
      },
      {
        heading: 'Où me trouver',
        paragraphs: ['Le moyen le plus rapide de signaler une erreur est d’ouvrir un ticket (issue) dans le dépôt du projet sur GitHub. Pour le reste, utilisez l’un des canaux ci-dessous.'],
        links: CHANNELS,
      },
      {
        heading: 'Quand vous aurez une réponse',
        paragraphs: ['Vektor MMA est un projet personnel mené par une seule personne. Je réponds dès que je le peux, et les demandes de retrait et de confidentialité passent en premier.'],
      },
    ],
  },
  es: {
    eyebrow: 'Escríbenos',
    title: 'Contacto',
    intro: '¿Encontraste un error en los datos, tienes una sugerencia o necesitas hablar de privacidad o derechos de autor? Escríbeme. Leo todos los mensajes.',
    sections: [
      {
        heading: 'Sobre qué escribir',
        bullets: [
          'Corrección de datos: un récord, un resultado, un evento o un perfil que esté mal.',
          'Sugerencias y dudas sobre el modelo de pronóstico y sobre cómo leer las probabilidades.',
          'Solicitud de retiro de una imagen o un texto, si eres titular de los derechos.',
          'Privacidad: cualquier solicitud ligada a la Política de privacidad.',
          'Alianzas, prensa y otros temas.',
        ],
      },
      {
        heading: 'Dónde encontrarme',
        paragraphs: ['La forma más rápida de reportar un error es abrir un issue en el repositorio del proyecto en GitHub. Para lo demás, usa cualquiera de los canales de abajo.'],
        links: CHANNELS,
      },
      {
        heading: 'Cuándo recibes la respuesta',
        paragraphs: ['Vektor MMA es un proyecto personal llevado por una sola persona. Respondo apenas puedo, y las solicitudes de retiro y de privacidad van primero.'],
      },
    ],
  },
}

const GUIDE: ByLang<InfoPage> = {
  pt: {
    eyebrow: 'Guia',
    title: 'Como ler as previsões',
    intro: 'Cada luta da Simulação traz a chance de vitória estimada pelo modelo e os fatores que mais pesaram nela. Este guia explica o que esses números significam e o que não significam.',
    sections: [
      {
        heading: 'O que essa chance quer dizer',
        paragraphs: [
          'Se o modelo dá 65% de chance a um lutador, isso não é uma promessa de que ele vai vencer. Significa que, em 100 lutas parecidas, o favorito venceu cerca de 65. Em outras palavras, o azarão ainda ganha em mais de uma a cada três vezes. Probabilidades perto de 50% indicam um confronto equilibrado.',
        ],
      },
      {
        heading: 'O que o modelo olha',
        paragraphs: [
          'Para cada luta, o modelo compara os dois atletas pelo que se sabia antes do gongo: idade, altura e envergadura, número de lutas e vitórias no UFC, sequência recente, tempo parado, pontuação de desempenho, precisão e defesa de golpes, quedas e tempo de controle, além de se a luta é pelo cinturão e quantos rounds terá. Ele não vê o resultado nem nada que aconteceu depois da luta.',
        ],
      },
      {
        heading: 'Quanto ele acerta',
        paragraphs: [
          'Em lutas recentes, que o modelo não viu no treino, ele acerta o vencedor em cerca de 6 de cada 10 lutas, melhor que o cara ou coroa (5 em 10), mas longe de infalível. A página Desempenho mostra esse resultado com as lutas reais e compara com regras simples, como escolher o lutador com mais vitórias.',
        ],
        links: [
          { label: 'Ver o modelo e as métricas', href: '/model' },
          { label: 'Ver o histórico de acertos', href: '/track-record' },
        ],
      },
      {
        heading: 'Como ler os fatores',
        paragraphs: [
          'Abaixo da previsão, as barras mostram quais características mais empurraram o resultado para um lutador ou para o outro, calculadas com SHAP. Elas explicam o cálculo do modelo, não a causa de uma vitória: uma diferença de idade pesar a favor de alguém não significa que a idade vá decidir a luta.',
        ],
      },
      {
        heading: 'O que o modelo não sabe',
        bullets: [
          'Lesões, corte de peso, preparação do camp e o estado emocional de cada lutador.',
          'Estreantes e lutadores com poucas lutas: sem histórico, o modelo usa valores típicos e a previsão fica mais incerta.',
          'O estilo contra estilo de forma detalhada, como um grappler contra um striker.',
          'Lutas fora do UFC: o histórico em outras organizações não entra nas contas.',
        ],
      },
      {
        heading: 'Como usar',
        paragraphs: [
          'Trate a previsão como ponto de partida para pensar o confronto, não como palpite pronto. Compare com o histórico entre os dois, as lutas recentes de cada um e os rankings. O projeto é feito para estudo e entretenimento; não é conselho de apostas.',
        ],
        links: [
          { label: 'Abrir a simulação', href: '/predictor' },
          { label: 'Ver o confronto direto', href: '/head-to-head' },
        ],
      },
    ],
  },
  en: {
    eyebrow: 'Guide',
    title: 'How to read the predictions',
    intro: 'Every fight in Predict comes with the model’s estimated win chance and the factors that weighed most on it. This guide explains what those numbers mean and what they do not.',
    sections: [
      {
        heading: 'What that chance means',
        paragraphs: [
          'If the model gives a fighter a 65% chance, that is not a promise that he or she will win. It means that out of 100 similar fights, the favorite won about 65. Put differently, the underdog still wins more than one time in three. Probabilities near 50% point to an evenly matched fight.',
        ],
      },
      {
        heading: 'What the model looks at',
        paragraphs: [
          'For each fight the model compares the two athletes by what was known before the opening bell: age, height and reach, number of UFC fights and wins, recent streak, time off, performance rating, striking accuracy and defense, takedowns and control time, plus whether it is a title fight and how many rounds it has. It sees neither the result nor anything that happened after the fight.',
        ],
      },
      {
        heading: 'How often it is right',
        paragraphs: [
          'On recent fights it did not see in training, it picks the winner in about 6 of every 10 fights, better than a coin flip (5 in 10) but far from infallible. The Track record page shows this on real fights and compares it with simple rules, such as picking the fighter with more wins.',
        ],
        links: [
          { label: 'See the model and its metrics', href: '/model' },
          { label: 'See the track record', href: '/track-record' },
        ],
      },
      {
        heading: 'How to read the factors',
        paragraphs: [
          'Below the prediction, bars show which characteristics pushed the result most toward one fighter or the other, calculated with SHAP. They explain the model’s arithmetic, not the cause of a win: an age gap weighing for someone does not mean age will decide the fight.',
        ],
      },
      {
        heading: 'What the model does not know',
        bullets: [
          'Injuries, weight cuts, training camp and each fighter’s state of mind.',
          'Debutants and fighters with few fights: without a record, the model uses typical values and the prediction is less certain.',
          'Style against style in detail, such as a grappler against a striker.',
          'Fights outside the UFC: the record in other organizations is not in the calculation.',
        ],
      },
      {
        heading: 'How to use it',
        paragraphs: [
          'Treat the prediction as a starting point for thinking about the matchup, not a ready-made pick. Compare it with the history between the two, each one’s recent fights and the rankings. The project is made for learning and entertainment; it is not betting advice.',
        ],
        links: [
          { label: 'Open the predictor', href: '/predictor' },
          { label: 'See the head-to-head', href: '/head-to-head' },
        ],
      },
    ],
  },
  fr: {
    eyebrow: 'Guide',
    title: 'Comment lire les prévisions',
    intro: 'Chaque combat des Pronostics s’accompagne de la chance de victoire estimée par le modèle et des facteurs qui ont le plus pesé. Ce guide explique ce que ces chiffres signifient et ce qu’ils ne signifient pas.',
    sections: [
      {
        heading: 'Ce que signifie cette chance',
        paragraphs: [
          'Si le modèle donne 65 % de chances à un combattant, ce n’est pas la promesse qu’il va gagner. Cela veut dire que, sur 100 combats semblables, le favori en a gagné environ 65. Autrement dit, l’outsider l’emporte encore plus d’une fois sur trois. Une probabilité proche de 50 % annonce un combat équilibré.',
        ],
      },
      {
        heading: 'Ce que regarde le modèle',
        paragraphs: [
          'Pour chaque combat, le modèle compare les deux athlètes d’après ce que l’on savait avant le premier gong : âge, taille et allonge, nombre de combats et de victoires à l’UFC, série récente, temps d’inactivité, cote de performance, précision et défense en frappe, amenées au sol et temps de contrôle, ainsi que le fait que ce soit un combat pour le titre et le nombre de rounds. Il ne voit ni le résultat ni rien de ce qui s’est passé après le combat.',
        ],
      },
      {
        heading: 'Son taux de réussite',
        paragraphs: [
          'Sur des combats récents qu’il n’a pas vus à l’entraînement, il trouve le vainqueur environ 6 fois sur 10, mieux que pile ou face (5 sur 10), mais loin d’être infaillible. La page Bilan le montre sur de vrais combats et le compare à des règles simples, comme choisir le combattant qui a le plus de victoires.',
        ],
        links: [
          { label: 'Voir le modèle et ses mesures', href: '/model' },
          { label: 'Voir l’historique des résultats', href: '/track-record' },
        ],
      },
      {
        heading: 'Comment lire les facteurs',
        paragraphs: [
          'Sous la prévision, des barres montrent quelles caractéristiques ont le plus fait pencher le résultat vers un combattant ou l’autre, calculées avec SHAP. Elles expliquent le calcul du modèle, pas la cause d’une victoire : un écart d’âge qui joue pour quelqu’un ne signifie pas que l’âge décidera du combat.',
        ],
      },
      {
        heading: 'Ce que le modèle ne sait pas',
        bullets: [
          'Les blessures, la perte de poids, la préparation du camp et l’état d’esprit de chacun.',
          'Les débutants et les combattants avec peu de combats : sans historique, le modèle utilise des valeurs typiques et la prévision est plus incertaine.',
          'Le style contre style en détail, comme un lutteur contre un frappeur.',
          'Les combats hors UFC : le palmarès dans d’autres organisations n’entre pas dans le calcul.',
        ],
      },
      {
        heading: 'Comment l’utiliser',
        paragraphs: [
          'Considérez la prévision comme un point de départ pour réfléchir à l’affrontement, pas comme un pronostic tout fait. Comparez-la à l’historique entre les deux, aux combats récents de chacun et aux classements. Le projet est fait pour apprendre et se divertir ; ce n’est pas un conseil de pari.',
        ],
        links: [
          { label: 'Ouvrir les pronostics', href: '/predictor' },
          { label: 'Voir le face-à-face', href: '/head-to-head' },
        ],
      },
    ],
  },
  es: {
    eyebrow: 'Guía',
    title: 'Cómo leer los pronósticos',
    intro: 'Cada pelea del Pronóstico trae la probabilidad de victoria estimada por el modelo y los factores que más pesaron en ella. Esta guía explica qué significan esos números y qué no significan.',
    sections: [
      {
        heading: 'Qué quiere decir una probabilidad',
        paragraphs: [
          'Si el modelo le da 65 % de probabilidad a un peleador, eso no es una promesa de que vaya a ganar. Significa que, de 100 peleas parecidas, el favorito ganó cerca de 65. Dicho de otro modo, el no favorito todavía gana más de una de cada tres veces. Las probabilidades cercanas al 50 % indican una pelea pareja.',
        ],
      },
      {
        heading: 'Qué mira el modelo',
        paragraphs: [
          'En cada pelea, el modelo compara a los dos atletas con lo que se sabía antes de la campana: edad, estatura y alcance, número de peleas y victorias en la UFC, racha reciente, tiempo de inactividad, puntuación de rendimiento, precisión y defensa de golpeo, derribos y tiempo de control, además de si es pelea por el título y cuántos asaltos tiene. No ve el resultado ni nada de lo que pasó después de la pelea.',
        ],
      },
      {
        heading: 'Cuánto acierta',
        paragraphs: [
          'En peleas recientes que no vio al entrenar, acierta el ganador en cerca de 6 de cada 10 peleas, mejor que lanzar una moneda (5 de cada 10), pero lejos de ser infalible. La página Historial lo muestra con peleas reales y lo compara con reglas simples, como elegir al peleador con más victorias.',
        ],
        links: [
          { label: 'Ver el modelo y sus métricas', href: '/model' },
          { label: 'Ver el historial de aciertos', href: '/track-record' },
        ],
      },
      {
        heading: 'Cómo leer los factores',
        paragraphs: [
          'Debajo del pronóstico, unas barras muestran qué características empujaron más el resultado hacia un peleador o el otro, calculadas con SHAP. Explican la cuenta del modelo, no la causa de una victoria: que una diferencia de edad pese a favor de alguien no significa que la edad vaya a decidir la pelea.',
        ],
      },
      {
        heading: 'Lo que el modelo no sabe',
        bullets: [
          'Lesiones, corte de peso, preparación del campamento y el estado de ánimo de cada peleador.',
          'Debutantes y peleadores con pocas peleas: sin historial, el modelo usa valores típicos y el pronóstico es más incierto.',
          'El estilo contra estilo en detalle, como un luchador contra un striker.',
          'Peleas fuera de la UFC: el récord en otras organizaciones no entra en el cálculo.',
        ],
      },
      {
        heading: 'Cómo usarlo',
        paragraphs: [
          'Toma el pronóstico como punto de partida para pensar el enfrentamiento, no como un pronóstico ya hecho. Compáralo con el historial entre los dos, las peleas recientes de cada uno y el ranking. El proyecto está hecho para aprender y entretener; no es consejo de apuestas.',
        ],
        links: [
          { label: 'Abrir el pronóstico', href: '/predictor' },
          { label: 'Ver el cara a cara', href: '/head-to-head' },
        ],
      },
    ],
  },
}

const PAGES: Record<InfoPageId, ByLang<InfoPage>> = { privacy: PRIVACY, terms: TERMS, contact: CONTACT, guide: GUIDE }

const EMAIL_LABEL: ByLang = { pt: 'E-mail', en: 'Email', fr: 'E-mail', es: 'Correo' }

/** The page in one language. With a contact address, the contact page lists it first among the channels. */
export function infoPage(id: InfoPageId, lang: UiLang, email?: string): InfoPage {
  const page = PAGES[id][lang]
  if (id !== 'contact' || !email) return page
  return {
    ...page,
    sections: page.sections.map((section) =>
      section.links === CHANNELS ? { ...section, links: [{ label: `${EMAIL_LABEL[lang]}: ${email}`, href: `mailto:${email}` }, ...CHANNELS] } : section,
    ),
  }
}

export function updatedLabel(lang: UiLang): string {
  return UPDATED_LABEL[lang]
}
