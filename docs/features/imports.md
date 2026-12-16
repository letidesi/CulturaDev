# Importação e indicadores da pesquisa

A área de trabalho oferece a administradores o cadastro, a consulta, a renomeação e a exclusão de importações. Cada importação reúne as respostas de um arquivo do Google Forms. Para demonstrar o fluxo, entre com uma conta administrativa e selecione **Testar com dados fictícios**. [Papéis e promoção de conta](../api/authentication.md#papéis-e-identidades)

## Preparar a importação

Selecione o CSV exportado do Google Forms. O sistema sugere o nome do arquivo para você identificar a importação na busca. Escolha a pergunta que define quem participa e informe as respostas de inclusão e exclusão. Em seguida, escolha as perguntas para o painel e liste as opções fechadas do formulário, uma por linha. Se quiser agrupar por tema, informe-o em **Tema da pergunta**. Clique em **Salvar respostas e gerar indicadores** para concluir.

Ao reconhecer o formato da pesquisa do TCC, a interface propõe as 24 perguntas em escala de concordância e frequência. A participação inclui as respostas **Sim, atualmente** e **Sim, anteriormente**. As colunas de perfil, seleção múltipla e texto livre ficam fora dessa configuração. Escolha **Escolher perguntas manualmente** para montar outra seleção. No formulário manual, informe cada resposta de inclusão em uma linha.

A API interpreta os bytes do arquivo como UTF-8, UTF-16 com marcador BOM ou Windows-1252. Use CSV separado por vírgulas, com cabeçalhos únicos e até 2.000 linhas de respostas. A interface aceita arquivos de até 60 KB e a API aplica também o limite do corpo JSON. O analisador aceita campos entre aspas e quebras de linha em campos entre aspas. O formulário visual gera internamente um mapeamento como este exemplo sintético.

```json
{
  "eligibility": {
    "column": "Atua ou atuou em desenvolvimento?",
    "yes": ["Sim, atualmente", "Sim, anteriormente"],
    "no": "Não"
  },
  "questions": [
    {
      "key": "communication",
      "column": "Como você avalia a comunicação?",
      "dimension": "Comunicação",
      "kind": "single",
      "options": ["Regular", "Boa"]
    }
  ]
}
```

Copie do instrumento aplicado os cabeçalhos e valores das opções fechadas. Use `single` para seleção única e `multiple` para múltipla seleção. Para `multiple`, a célula separa opções por vírgula e espaço e cada opção deve ser livre desse separador. Os valores são comparados após remover espaços nas extremidades. Opções repetidas na mesma célula contam uma vez. O mapeamento do questionário real depende da confirmação dos cabeçalhos, das opções e da regra de elegibilidade da coleta.

Uma resposta marcada como inelegível é descartada. Uma marcação de elegibilidade desconhecida ou uma opção fechada inválida em linha elegível rejeita o lote inteiro. O erro indica posição `csv.linha.coluna` quando há uma célula identificável. Os índices começam em 1 e uma célula com várias linhas é identificada pela última linha física do registro. Colunas fora do dicionário são ignoradas. Inclua apenas opções fechadas verificadas no formulário. Evite dados pessoais nos nomes dos lotes e nos rótulos do dicionário.

O TCC também prevê análise temática da pergunta aberta e das respostas personalizadas em “Outro”. Essa análise fica fora do importador de opções fechadas. Para incluir uma pergunta com “Outro” no painel, primeiro confirme com um exemplo fictício como o Forms representa essa opção no CSV. Se o texto livre vier dentro da coluna mapeada, a validação atual rejeitará o lote e indicará a célula.

## Indicadores e privacidade

- A base de cálculo de cada item contém apenas participantes elegíveis que responderam à pergunta. A frequência de cada opção é dividida por essa base. Em múltipla seleção, os percentuais podem somar mais de 100%.
- A regra inicial oculta a distribuição inteira se o item tiver menos de cinco respostas válidas ou se uma opção tiver de uma a quatro ocorrências. Um item sem resposta mostra um estado vazio. A regra opera por lote e item. Use dados sintéticos na demonstração pública.
- A interface informa quantas perguntas têm resultados disponíveis, agrupa os resultados visíveis por tema e lista sob demanda as perguntas protegidas ou sem respostas válidas. Os títulos das escalas do TCC mostram apenas o enunciado de cada item. Abrir a lista de perguntas protegidas exibe seus títulos, sem frequências ou percentuais.
- A visão geral mostra o total de respostas recebidas e elegíveis. O filtro indica quantas perguntas de cada tema têm resultados disponíveis e ajusta os gráficos e a lista de perguntas protegidas ao tema selecionado.
- Para escolha única com as cinco opções de concordância do questionário, o serviço soma as duas opções de discordância em **Discorda** e as duas de concordância em **Concorda**. **Neutro** representa a opção intermediária. O denominador continua sendo o total de respostas válidas para o item. A supressão é aplicada depois do agrupamento. A API retorna apenas os grupos exibíveis dessa escala, identificados pelo formato `agreement_grouped`. Outras escalas conservam suas opções.
- PostgreSQL guarda metadados do lote, a impressão digital do CSV, o dicionário e as opções fechadas mapeadas. O arquivo bruto, as colunas de identificação e as respostas livres fora do dicionário não são persistidos pelo importador. A API não tem rota de leitura das respostas individuais.
- O mesmo conteúdo CSV é rejeitado enquanto seu lote existir. A checagem não deduplica participantes entre exportações distintas. Ao excluir um lote, o sistema apaga as respostas vinculadas. Para corrigir o conteúdo de um lote, exclua-o e importe a versão corrigida.

## Consulta para membros

Importações novas e existentes começam restritas ao administrador. Na linha da pesquisa, escolha **Compartilhar** e confirme para disponibilizar os indicadores agregados a todos os membros autenticados. No painel de membros, cada pesquisa compartilhada aparece em um cartão com a ação **Ver indicadores**. A consulta mostra as perguntas com distribuição exibível, seus temas, denominadores por item, frequências e percentuais. O painel administrativo concentra os totais da importação, as perguntas protegidas e as ações sobre o CSV.

**Retirar acesso** remove a pesquisa da lista de membros e faz o link de consulta retornar `404`. A pesquisa e as respostas armazenadas continuam acessíveis ao administrador. A API aplica o controle de compartilhamento a cada consulta.

## Relatório da pesquisa

Como administrador, abra os indicadores da importação e selecione **Abrir relatório**. O relatório reúne todos os temas da pesquisa, os totais recebidos e elegíveis, o critério de participação e a forma de calcular os percentuais. Os gráficos incluem apenas distribuições que passaram pela regra de privacidade. As perguntas protegidas e sem resposta aparecem como totais no relatório.

Selecione **Imprimir ou salvar PDF** e, no diálogo do navegador, escolha **Salvar como PDF**. O layout de impressão usa papel A4 e omite os controles de navegação. A consulta do relatório usa os dados agregados do lote e a configuração de elegibilidade, sem ler o arquivo original.

## API

As rotas `/api/imports` exigem o papel `admin`. As rotas `/api/research` exigem autenticação e retornam pesquisas compartilhadas. Os erros usam Problem Details. As consultas do painel administrativo guardam filtro, página e lote selecionado na URL. `GET /api/imports/:id/report` retorna os metadados do lote, os critérios de elegibilidade e os indicadores agregados para o relatório.

| Método e rota                       | Resultado                                                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/imports/columns`         | Recebe `{ file }` em Base64 e retorna os cabeçalhos para montar o formulário.                                                               |
| `POST /api/imports`                 | Recebe `{ name, file, questionnaire }` para arquivos em Base64 ou `{ name, csv, questionnaire }` para texto e cria o lote com status `201`. |
| `GET /api/imports`                  | Lista lotes com `search`, `page` e `pageSize`.                                                                                              |
| `GET /api/imports/:id`              | Retorna metadados do lote.                                                                                                                  |
| `PATCH /api/imports/:id`            | Recebe `{ name }` e atualiza o nome.                                                                                                        |
| `DELETE /api/imports/:id`           | Exclui o lote e retorna seu identificador.                                                                                                  |
| `GET /api/imports/:id/indicators`   | Retorna cada item como `visible`, `empty` ou `suppressed`.                                                                                  |
| `PATCH /api/imports/:id/visibility` | Recebe `{ sharedWithMembers }` e atualiza o acesso dos membros.                                                                             |
| `GET /api/research`                 | Lista os nomes e identificadores das pesquisas compartilhadas com paginação.                                                                |
| `GET /api/research/:id`             | Retorna o nome e os indicadores exibíveis de uma pesquisa compartilhada ou `404` quando indisponível.                                       |

Os códigos esperados incluem `401` sem sessão, `403` para membros, `404` para lote inexistente, `409` para CSV já importado e `422` para dados inválidos. Aplique as migrações conforme o [guia da API](../api/README.md). Execute `pnpm verify` e `pnpm --filter @culturadev/web test:e2e` para conferir a etapa.
