# Publicação do Vektor MMA

A Vercel publica o frontend de `frontend/`. O build inclui o conteúdo gerado em
`frontend/src/seo/` para os quatro idiomas. O rewrite de `frontend/vercel.json`
encaminha `/api/*` ao serviço FastAPI no Railway. O Dockerfile da raiz copia
`data/` para a imagem. Um deploy da Vercel deixa essa imagem intacta.

## Configuração do Railway e do GitHub

1. No Railway, abra o projeto **vektormma**, selecione **production** e localize
   o serviço com o domínio `ufc-fight-predictor-api-production.up.railway.app`.
   Confirme que o Dockerfile e o arquivo de configuração vêm da raiz do repo.
2. Em **Project Settings → Tokens**, crie um **Project Token** com escopo no
   ambiente **production**. No repositório GitHub, abra **Settings → Secrets and
   variables → Actions → Secrets** e crie `RAILWAY_TOKEN`. Na aba **Variables**,
   configure `RAILWAY_SERVICE_ID` com o ID do serviço da API no Railway.
3. Execute **Actions → Deploy API and verify results → Run workflow** na
   `main` para validar essa configuração pela primeira vez. Ao confirmar o
   fluxo, desative o deploy automático pela integração GitHub no serviço Railway
   se ele também estiver ativo. Mantenha o domínio e o volume existente.
4. Pushes da `main` disparam o deploy do backend após o CI. **Update data**
   dispara o mesmo workflow explicitamente depois de publicar o commit de dados
   já testado, pois o push feito com `GITHUB_TOKEN` não dispara outro workflow
   de push no GitHub. Ambos publicam o checkout completo daquele commit.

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
