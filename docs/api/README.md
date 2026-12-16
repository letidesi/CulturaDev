# API

A API NestJS valida a configuração antes de iniciar, exige que as migrações tenham sido aplicadas e descobre o provedor OpenID Connect configurado. Use um PostgreSQL dedicado ao projeto e um cliente OIDC confidencial com Authorization Code, autenticação `client_secret_basic` e chaves públicas disponíveis por JWKS. O provedor precisa anunciar `S256` nos metadados de descoberta.

| Variável   | Valor padrão  | Formato aceito                                         |
| ---------- | ------------- | ------------------------------------------------------ |
| `NODE_ENV` | `development` | `development`, `test` ou `production`                  |
| `HOST`     | `127.0.0.1`   | Texto não vazio após remover espaços nas pontas        |
| `PORT`     | `3001`        | Inteiro decimal entre 1 e 65535, devolvido como número |

Variáveis omitidas recebem os padrões da tabela. Os campos abaixo são obrigatórios.

| Variável                                | Valor esperado                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| `DATABASE_URL`                          | URL de PostgreSQL com as credenciais e opções TLS do ambiente                         |
| `WEB_ORIGIN`                            | Origem exata da interface, sem caminho                                                |
| `OIDC_ISSUER`                           | URL HTTPS do emissor, incluindo o caminho do tenant quando aplicável                  |
| `OIDC_CLIENT_ID` e `OIDC_CLIENT_SECRET` | Credenciais do cliente confidencial                                                   |
| `OIDC_REDIRECT_URI`                     | URL pública do callback com caminho `/api/auth/oidc/callback`, registrada no provedor |
| `AUTH_ACCESS_KEY` e `AUTH_FLOW_KEY`     | Duas chaves independentes de 32 bytes em Base64URL, sem padding                       |

Copie `apps/api/.env.example` para `apps/api/.env`. Use o comando abaixo duas vezes para preencher as duas chaves com valores diferentes. Mantenha os valores apenas no ambiente local ou no gerenciador de segredos da hospedagem.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Execute na raiz do repositório.

```bash
pnpm install --frozen-lockfile
pnpm --filter "@culturadev/api..." build
pnpm --filter @culturadev/api db:migrate
pnpm --filter @culturadev/api start
```

Consulte `GET /api/health` para verificar se o servidor está respondendo. A migração usa uma transação e registra a versão aplicada em `schema_migrations`. Em hospedagem, configure `HOST=0.0.0.0` e use a porta fornecida pelo serviço. Registre o callback HTTPS da origem pública que encaminha as chamadas para a API. [Plano de implantação sem Azure](../deploy.md)

## Validação

`pnpm verify` executa a suíte completa. Os testes da API usam um PostgreSQL em memória via PGlite localmente e um contêiner PostgreSQL 17 no GitHub Actions. A CI gera uma senha descartável a cada execução, mascara o valor nos logs e limita o acesso ao banco à interface local do runner. Para testar com PostgreSQL local, configure `TEST_DATABASE_URL` apontando para um banco de testes com permissão de criar schemas. A suíte cria e remove seu próprio schema nessa conexão. O servidor OIDC é simulado nos dois casos e fornece tokens de identidade assinados para verificar código, PKCE, estado, nonce e assinatura.

Consulte [autenticação e localização](authentication.md) para as rotas de sessão, [contratos compartilhados](contracts.md) para os envelopes HTTP e [importação e indicadores](../features/imports.md) para as rotas administrativas.
