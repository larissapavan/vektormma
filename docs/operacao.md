# Edição dos dados do Vektor MMA

Abra [Update data](https://github.com/larissapavan/vektormma/actions/workflows/update-data.yml) no navegador do celular ou computador. Com uma conta com permissão de escrita, selecione **Run workflow** e a branch **main**. O repositório, o histórico e os logs são públicos. Use apenas informações e links públicos, sem credenciais.

Selecione a operação e a organização. Copie a grafia exata da base, inclusive acentos. Forneça a fonte HTTPS em todas as correções. Deixe em branco os campos sem uso.

| Operação | Preenchimento |
|---|---|
| cancelar | Evento, data AAAA-MM-DD e os dois atletas. Confirme a retirada na fonte antes de executar. |
| adicionar | Mesmos campos e categoria em value. O evento e ambos os atletas já devem existir. Para substituição, publique o cancelamento primeiro. |
| resultado | Evento, data, atletas e em value o vencedor, método, round e tempo separados por barras verticais, como `Nome completo \| KO/TKO \| 2 \| 3:15`. |
| cartel | Atleta e vitórias-derrotas-empates em value, como 12-3-1. |
| foto | Atleta e caminho de retrato já disponível, como /fighter-photos/arquivo.webp. |
| nome | No UFC, informe o nome alternativo em athlete e o nome oficial em value. |
| ranking | Categoria em event, atleta e posição em value. Troca as posições de dois atletas da categoria. |
| campeao | Categoria em event e novo campeão já ranqueado. Para o UFC, inclua data e nome da luta pelo título em value. |
| desfazer | ID da edição em athlete, disponível em data/raw/editorial.json após a primeira correção. Se o registro mudou, revise o histórico antes de fazer nova correção. |
| atualizar | Coleta programada. results_only restringe a busca aos resultados. |

Confira o resultado em Actions e revise as diferenças no pull request de dados antes de incorporar. Aguarde a publicação antes de executar outra correção relacionada. Uma falha de validação exige revisão dos campos e da fonte.

Consulte o arquivo mma-review.json no artefato mma-review da execução em Actions para investigar divergências. Uma ausência na coleta pode ser temporária. O histórico usa a data de observação e só detecta diferenças entre coletas.
