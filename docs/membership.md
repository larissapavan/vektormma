# Assinatura do simulador UFC

A API entrega a probabilidade e até três fatores no acesso grátis. Contas Premium recebem o detalhamento completo e podem pedir cenários explícitos de três e cinco rounds. Vitrines públicas, perfis, resultados e o histórico de acertos continuam disponíveis. Este lançamento cobre o simulador UFC. Os simuladores de outras organizações e o histórico editorial de eventos ficam públicos.

## Configuração

- No Supabase Auth, habilite cadastro por e-mail e senha, confirmação de e-mail e o envio de mensagens pelo seu domínio. Configure a URL pública do Vektor como URL do site. Na API do Vektor, defina `SUPABASE_URL` e `SUPABASE_ANON_KEY` com a URL e a chave pública do projeto.
- No Stripe, crie um preço recorrente mensal com o valor e a moeda escolhidos e habilite o portal do cliente. Configure na API `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID` e `MEMBERSHIP_APP_URL` (URL pública do Vektor, sem caminho).
- Aponte um webhook Stripe para `/membership/stripe-webhook` no domínio da API. Selecione `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated` e `customer.subscription.deleted`. Defina `STRIPE_WEBHOOK_SECRET` com a chave de assinatura do endpoint.
- Monte um volume persistente gravável no serviço da API e defina `MEMBERSHIP_DB` com um caminho dentro dele, por exemplo `/data/membership.sqlite3`. Use uma instância da API para este banco SQLite e inclua o volume no backup. O banco guarda vínculos e permissões, enquanto o Supabase Auth gerencia credenciais e o Stripe gerencia pagamentos.
- Na Railway, a API confere se o caminho absoluto de `MEMBERSHIP_DB` está dentro de `RAILWAY_VOLUME_MOUNT_PATH` e se a pasta existe. Sem esse vínculo, o cadastro e a cobrança permanecem desativados. A checagem do caminho não cria backups.
- Valide primeiro no modo de teste do Stripe. Cadastre uma conta, confirme o e-mail, abra o checkout, complete a assinatura de teste, atualize o status no simulador, compare os rounds e cancele pelo portal. Teste também a expiração e o acesso anônimo.

## Backup e restauração

No Railway, abra o volume conectado à API em **vektormma → production** e
acesse **Backups**. Confira se `MEMBERSHIP_DB` aponta para o volume antes de
agendar backups e confirme os custos de armazenamento no plano atual.

Para gerar uma cópia consistente enquanto a API está ativa, execute no
serviço com acesso ao mesmo volume e a `MEMBERSHIP_DB`. Use um diretório
privado já existente, sem exposição por HTTP. O destino deve ser um arquivo novo.

```sh
python -m scripts.backup_membership "/data/backups/membership-$(date -u +%Y-%m-%dT%H%M%SZ).sqlite3"
```

O comando inclui transações confirmadas no WAL e verifica a integridade da
cópia antes de disponibilizá-la. Guarde uma cópia protegida fora do volume
original. Para ensaiar a recuperação, copie o backup para um volume separado e
aponte `MEMBERSHIP_DB` de uma API de teste para esse arquivo. Valide leitura de
contas e favoritos sem usar credenciais ou webhooks de produção. O SQLite
contém e-mails e vínculos de assinatura, então restrinja o acesso ao backup.

## Administração

Execute os comandos no ambiente da API a partir da raiz do projeto, com o mesmo `MEMBERSHIP_DB`. A conta precisa ter confirmado o e-mail e entrado pelo menos uma vez.

```sh
python -m scripts.manage_membership list
python -m scripts.manage_membership grant atleta@example.com
python -m scripts.manage_membership revoke atleta@example.com
python -m scripts.manage_membership audit atleta@example.com
```

Revogar retira apenas o acesso manual. Uma assinatura ativa continua dando acesso até seu encerramento no Stripe. O plano e o preço são editados no Stripe. A validação da sessão consulta o Supabase Auth em cada operação autenticada.

## Acompanhamento de cards

O Radar público fica na página de cada card do UFC. Assinantes podem acompanhar um card antes dos resultados. A primeira gravação fica como referência, mesmo que o usuário atualize o painel. Em Eventos, **Meus cards** reúne as análises salvas e sinaliza mudanças detectadas desde essa gravação. A revisão usa os resultados oficiais e o mesmo banco persistente da assinatura.

Os avisos aparecem dentro do app ao consultar os dados atualizados. A lista de cancelamentos fornece o motivo quando existe um registro para o mesmo confronto e evento. Onde a fonte só indica que a luta saiu do card, a interface usa esse status. A associação de eventos renomeados usa os aliases cadastrados.

## Central internacional de MMA

A rota pública `/mma` reúne agenda, resultados, busca de atletas e eventos. Os favoritos ficam no navegador para visitantes e no banco da assinatura para usuários autenticados, inclusive no plano grátis. Os avisos dos favoritos ficam na central e comparam a agenda atual com a última leitura. A exportação CSV de eventos usa os filtros da agenda e exige Premium.

As fontes de eventos atuais normalmente entregam a data, sem horário de início com fuso ou transmissão por país. Quando houver dados oficiais, cadastre-os em `data/raw/agenda_metadata.json`, com a chave `organização:slug`. Exemplo de formato com domínio reservado para ilustração:

```json
{
  "ufc:card-exemplo": {
    "starts_at": "2027-01-16T19:00:00-08:00",
    "broadcasts": { "BR": "https://example.com/transmissao" }
  }
}
```

O horário precisa incluir deslocamento UTC ou `Z`. Horários que a coleta encontra no ESPN, PFL e ONE podem preencher a agenda. O cadastro manual tem prioridade. Para o Brasil, a agenda usa o horário de Brasília. Nos outros mercados, usa o fuso do navegador. Links de transmissão são exibidos apenas para o país escolhido e quando cadastrados. O link da fonte do card é separado.

### Modo Evento, calendário e pesquisa histórica

As páginas dos cards do UFC consultam novamente os resultados a cada dois minutos enquanto estão visíveis, até o fim do card. A opção **Atualizar card** pede uma consulta imediata. O horário exibido é o da consulta. O acervo registra resultados publicados e lutas pendentes, sem estado de transmissão ou de luta em andamento.

O controle de spoilers fica no cabeçalho e é salvo no navegador. As páginas de evento e de resultado ocultam vencedor, método e acerto do palpite até que a pessoa escolha revelar o resultado.

A aba **Pesquisa** da Central libera a comparação Premium de cartéis por atleta e organização. Cada atleta pode usar um período diferente. A divisão é oferecida após a primeira consulta e o filtro por tipo de vitória restringe o conjunto aos triunfos daquele tipo. Os totais cobrem as lutas registradas nas fontes selecionadas.

## Configuração de privacidade e cobrança

- No Stripe, publique a URL dos Termos de Uso nas informações públicas da empresa. O Checkout exige aceitação dos termos. Configure o portal para cancelar ao final do período pago e confira preço, moeda, tributos, renovação e comportamento de cancelamento em modo de teste. A cobrança real e a comercialização em cada país dependem dessa validação.
- Defina, com base nos fornecedores e obrigações aplicáveis, os prazos de retenção de conta, registros técnicos e cobrança. Documente as regiões e as garantias usadas para transferências internacionais. A política pública explica os critérios gerais e encaminha pedidos de dados à página de contato.
- Use o canal de contato para receber pedidos de acesso ou exclusão. Verifique a identidade e trate a conta no Supabase, o cadastro e as preferências no banco do Vektor e os registros pertinentes no Stripe. Considere obrigações de retenção e backups ao informar o que foi removido.
- O HTML do app não carrega o AdSense. Antes de ativar anúncios, revise o fluxo de consentimento e a possibilidade de revogação conforme os mercados atendidos.
