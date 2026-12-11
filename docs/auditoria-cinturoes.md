# Auditoria do histórico de cinturões do UFC

A revisão cruzou os detalhes de luta, os cards e os reinados das 12 categorias. A base inicial tinha 485 lutas marcadas como valendo título em `fight_details.csv`. Esse total inclui marcas herdadas de torneios, que usam a palavra “título” para designar o vencedor da competição.

## Correções

- Removidas 70 marcações de cinturão divisional em finais do The Ultimate Fighter, Road to UFC e torneios antigos. Exemplos incluem Griffin vs. Bonnar, Ferguson vs. Nijem e Whittaker vs. Scott. As lutas continuam no cartel dos atletas.
- Preservadas as disputas divisionais em eventos do The Ultimate Fighter, entre elas Esparza vs. Namajunas, Montaño vs. Modafferi, Johnson vs. Elliott e Jędrzejczyk vs. Gadelha.
- Excluído o cinturão BMF do histórico divisional, com base na identificação do próprio projeto.
- Reconhecidas conquistas com um dia de diferença entre a data da transmissão e a data local do reinado, desde que o evento corresponda. Exemplos incluem Yan vs. Aldo, Figueiredo vs. Benavidez e Rodríguez vs. Emmett.
- Reconhecidas defesas de títulos interinos documentadas nos reinados, mesmo sem a duração do reinado preenchida. Exemplos incluem Barão vs. McDonald e Aspinall vs. Blaydes.
- Ajustada a categoria usada no histórico de cinturões para lutas antigas de Frank Shamrock, Tito Ortiz e Pat Miletich. Os nomes de peso da época diferem dos nomes atuais.
- Nos cards de cinturão vago com um evento de contexto mapeado, as fichas exibem um link para esse evento no UFC.com além da fonte do resultado, quando disponível.

## Pendências

- A responsável pelo projeto informou que Tom Aspinall e Valentina Shevchenko deixaram os cinturões vagos por lesão. Para Aspinall, a causa informada foi a lesão no olho sofrida contra Ciryl Gane no UFC 321. O resultado sem vencedor está registrado na base. Para Shevchenko, a reportagem atribui ao treinador Pavel Fedotov a descrição da lesão nos ligamentos do ombro e das costas e a estimativa de cerca de oito meses de recuperação. [AG Fight · UOL](https://www.uol.com.br/esporte/ultimas-noticias/ag-fight/2026/09/07/treinador-revela-lesao-que-fez-valentina-shevchenko-abrir-mao-de-cinturao-do-ufc.htm)
- Ausências em registros antigos e metadados de fontes externas não foram preenchidas por semelhança de nomes, número de rounds ou posição no card. O cruzamento local identifica divergências, mas não comprova sozinho que todos os resultados e motivos históricos foram verificados individualmente.
- Os links de evento dão contexto. Verificar uma causa específica de vacância ou retirada exige a declaração ou reportagem correspondente.
