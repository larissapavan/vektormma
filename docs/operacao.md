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

## Painel privado da redação

O painel é um serviço separado da API pública. Em uma cópia atualizada do projeto, com as dependências Python instaladas, defina a variável de ambiente VEKTOR_DESK_KEY com uma chave aleatória de pelo menos 32 caracteres ASCII fornecida pelo gerenciador de senhas. Não salve a chave no repositório.

Execute `python -m scripts.private_desk`. Acesse `http://127.0.0.1:8787` com usuário `editor` e a chave como senha. No celular, use um túnel privado com HTTPS ou encaminhamento SSH da porta 8787. Mantenha o servidor restrito ao endereço local. A autenticação do navegador dura até o encerramento da sessão.

- Em modo local, revise a prévia e confirme para editar a cópia de trabalho. Execute `python -m scripts.validate_data` após a edição. O site público permanece intacto.
- Para publicação, inicie o serviço em uma cópia limpa e atualizada da main com GitHub CLI autenticado e VEKTOR_DESK_PUBLISH=1. A confirmação envia os campos públicos ao fluxo protegido de atualização, que refaz a validação. Confira a execução antes de repetir ou desfazer. Atualize a cópia após a publicação para obter o histórico novo.
- A auditoria trabalha em uma cópia temporária. Uma posição repetida pode representar empate. Os casos de nomes semelhantes, cartel abaixo das vitórias ou derrotas documentadas e retrato ausente precisam de conferência individual. Datas de coleta indicam a última verificação da fonte.
