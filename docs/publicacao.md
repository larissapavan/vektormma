# Publicação do Vektor MMA

A Vercel publica o frontend de `frontend/`. O build inclui o conteúdo gerado em
`frontend/src/seo/` para os quatro idiomas. O rewrite de `frontend/vercel.json`
encaminha `/api/*` ao serviço FastAPI no Railway. O Dockerfile da raiz copia
`data/` para a imagem. Um deploy da Vercel deixa essa imagem intacta.

## Configuração do Railway e do GitHub

1. No Railway, abra o projeto **vektormma**, selecione **production** e localize
   o serviço com o domínio `ufc-fight-predictor-api-production.up.railway.app`.
   Confirme que o Dockerfile e o arquivo de configuração vêm da raiz do repo.
2. Em **Project Settings → Tokens**, use um **Project Token** com escopo no
   ambiente **production**. No GitHub, abra **Settings → Environments →
   railway-production** (crie o ambiente se necessário). Em **Deployment branches
   and tags**, selecione **Selected branches and tags** e adicione apenas a
   branch `main`. Em **Environment secrets**, cadastre `RAILWAY_TOKEN`. Em
   **Environment variables**, configure `RAILWAY_SERVICE_ID` com o ID do serviço
   da API.
3. Execute **Actions → Deploy API and verify results → Run workflow** na
   `main` para validar essa configuração pela primeira vez. Ao confirmar o
   fluxo com o secret do ambiente, remova a cópia de `RAILWAY_TOKEN` em
   **Settings → Secrets and variables → Actions → Repository secrets**.
   Se a integração nativa com GitHub também fizer deploy, desative o gatilho
   automático no serviço Railway. Mantenha o domínio e o volume existente.
4. Pushes da `main`, incluindo merges de PR feitos pelo GitHub App da coleta,
   disparam o deploy do backend após o CI. O deploy manual também exige CI
   aprovado no SHA exato da ponta da `main`. Ambos publicam o checkout completo
   daquele commit.

## Proteção da branch principal

No GitHub, abra **Settings → Rules → Rulesets → New branch ruleset**. Aplique a
regra à `main`, bloqueie force pushes e a exclusão e exija os checks
`Backend (lint, types, pytest)` e `Frontend (lint, typecheck, build)` da
integração GitHub Actions. A coleta publica por PR e pode usar a mesma regra
sem exceção na **Bypass list**. Em **Settings → General → Pull Requests**,
mantenha **Allow merge commits** habilitado, pois o workflow usa esse tipo de
merge.

## GitHub App da coleta automática

1. Na conta dona do repositório, abra **Settings → Developer settings →
   GitHub Apps → New GitHub App**. Escolha um nome como
   `vektormma-data-publisher-larissapavan`, use
   `https://www.vektormma.com/` como **Homepage URL** e desmarque **Active** em
   **Webhook**. Deixe os campos de callback e os eventos vazios. Em **Where
   can this GitHub App be installed?**, selecione **Only on this account**.
2. Em **Repository permissions**, selecione **Contents → Read and write** e
   **Pull requests → Read and write**. O GitHub inclui **Metadata → Read-only**.
   Clique em **Create GitHub App**. Na página do app, copie o **Client ID** e
   clique em **Generate a private key** para baixar o arquivo PEM.
3. No menu do app, clique em **Install App**, selecione sua conta, escolha
   **Only select repositories**, marque apenas `larissapavan/vektormma` e
   confirme em **Install**.
4. No repositório, abra **Settings → Environments** e crie o ambiente
   `data-publishing`. Em **Deployment branches and tags**, escolha **Selected
   branches and tags** e adicione somente a branch `main`. Deixe **Required
   reviewers** desmarcado para a publicação continuar automática.
5. No ambiente `data-publishing`, em **Environment variables**, adicione
   `DATA_PUBLISHER_APP_CLIENT_ID` com o **Client ID**. Em **Environment
   secrets**, adicione `DATA_PUBLISHER_APP_PRIVATE_KEY` com todo o conteúdo do
   PEM, incluindo as linhas `BEGIN` e `END`. Cadastre a chave diretamente no
   GitHub. Guarde-a fora do repositório.
6. Abra **Actions → Update data → Run workflow**, selecione a `main` e marque
   `results_only`. Se houver dados para publicar, o workflow faz a coleta,
   abre um PR com o App, aguarda o CI e mescla o SHA verificado. O merge dispara
   o CI da `main` e o deploy que verifica o domínio público.

Se o CI falhar ou a `main` avançar durante a validação, o PR fica aberto para
inspeção. Uma nova execução coleta os dados sobre a base atual. A chave do
App fica disponível ao job de publicação, separado da coleta e do deploy.

O workflow compara a origem do Railway e `www.vektormma.com/api`. Ele verifica
vencedores, métodos, rounds, modalidades, a agenda e amostras do histórico de
lutadores. Também confere o HTML dos cards recentes nos quatro idiomas. A
verificação periódica do GitHub continua comparando a API com os CSVs da
`main`. Para investigar a produção sem enviar outro deploy, use a opção
`verify_only` no workflow. Um erro de token ou de configuração aparece
separadamente das divergências nos resultados.

## Diagnóstico

Se origem e domínio servirem dados antigos, confira o último deploy do Railway,
a revisão e se o build incluiu `data/raw/`. Se só o domínio estiver atrasado,
confira o rewrite da Vercel e os cabeçalhos de cache. Se só o HTML estiver
atrasado, confira o snapshot da Vercel e regenere o conteúdo com
`python -m scripts.build_seo_athletes` após validar os CSVs. O verificador usa
os endpoints públicos sem parâmetros de cache.

## Limites da API

O Dockerfile desabilita a interpretação automática de cabeçalhos de proxy no
Uvicorn. A aplicação usa a conexão como padrão e só lê o endereço encaminhado
quando `TRUSTED_PROXY_HOPS` está configurado. O serviço responde pelo domínio
direto do Railway e pelo rewrite da Vercel. Antes de mudar a contagem de
proxies, confirme quantos intermediários confiáveis acrescentam um endereço
em cada caminho, incluindo o webhook externo. Use `RATE_LIMIT_DEBUG=1`
temporariamente para ver a contagem e a origem da chave sem registrar IPs.
Checagens dos limites devem confirmar que visitantes diferentes têm cotas
separadas e que os dois caminhos continuam disponíveis. Se as cadeias forem
diferentes, mantenha o ajuste conservador e use as regras de rate limiting da
Vercel para o caminho público quando estiverem disponíveis no plano.
