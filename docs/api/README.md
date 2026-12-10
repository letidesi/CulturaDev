# API

A fundação disponibiliza `parseApiEnv` em `@culturadev/config`. O ponto de entrada de `apps/api` usará essa função com `process.env` para validar a configuração antes de iniciar o servidor.

| Variável   | Valor padrão  | Formato aceito                                         |
| ---------- | ------------- | ------------------------------------------------------ |
| `NODE_ENV` | `development` | `development`, `test` ou `production`                  |
| `HOST`     | `127.0.0.1`   | Texto não vazio após remover espaços nas pontas        |
| `PORT`     | `3001`        | Inteiro decimal entre 1 e 65535, devolvido como número |

Variáveis omitidas recebem os padrões. Valores inválidos geram um erro de validação com os campos responsáveis. A configuração devolvida contém apenas os campos declarados no schema. Em hospedagem, configure `HOST=0.0.0.0` e use a porta indicada pelo serviço.

`pnpm test` verifica padrões, normalização, limites, entradas inválidas e exclusão de variáveis alheias ao schema. O limiar do módulo é de 100% para linhas, funções e ramificações.

O [contrato compartilhado](contracts.md) define paginação, respostas de sucesso, Problem Details e chaves de cache. Rotas, autenticação e negociação de idioma serão documentadas com a implementação da API.
