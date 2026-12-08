# RFC-001 — Arquitetura do monorepo

**Status** — Proposta para validação no Passo 1.

## Contexto e decisão

O CulturaDev organiza e apresenta indicadores a partir do questionário acadêmico já encerrado. A metodologia do TCC registra React, ASP.NET Core e PostgreSQL. A solicitação técnica que orienta esta RFC adota Next.js com React e uma API Node.js/TypeScript, com NestJS previsto no Passo 3, e preserva PostgreSQL. A versão acadêmica deverá refletir essa escolha após a validação do Passo 1.

A raiz do repositório mantém um lockfile pnpm. O Turborepo coordena tarefas na raiz de cada pacote, compila dependências antes dos consumidores e executa o build de cada workspace antes de seus testes. Node.js 26 LTS é a linha de referência para desenvolvimento, CI e hospedagem. A interface adotará a linha ativa LTS do Next.js quando for implementada. [Calendário Node.js](https://github.com/nodejs/Release) · [Política de suporte do Next.js](https://nextjs.org/support-policy)

## Limites entre workspaces

| Workspace            | Responsabilidade e dependências internas previstas                                                  |
| -------------------- | --------------------------------------------------------------------------------------------------- |
| `apps/api`           | Autenticação, autorização, i18n, importações, persistência e agregação. Consome config e contracts. |
| `apps/web`           | Interface, sessão e cache de dados. Consome config, contracts e ui-tokens.                          |
| `packages/config`    | Ferramentas compartilhadas e configuração de ambiente.                                              |
| `packages/contracts` | Schemas, respostas, Problem Details e chaves de consulta sem dependência dos apps.                  |
| `packages/ui-tokens` | Tokens e tema compartilhado do Ant Design.                                                          |

Declare dependências internas pelo nome do pacote, com `workspace:*`. Use os pontos de entrada declarados em `exports`. Os aplicativos se comunicam por HTTP e mantêm suas configurações de TypeScript específicas, estendendo a base comum.

## Entregas incrementais

1. Fundação, RFC, automação de qualidade e padrões de PR.
2. Contratos base, Problem Details conforme RFC 7807, chaves tipadas de consulta e tokens Ant Design.
3. API com JWT de curta duração, refresh rotativo e revogável, OAuth 2.0/OIDC com Authorization Code e PKCE, RBAC e i18n para `pt-BR`, `en` e `es`.
4. Interface com Next.js App Router, Ant Design, TanStack Query, renovação silenciosa e envio de `Accept-Language`.
5. CRUD de referência ligado ao domínio da pesquisa, com invalidação de chaves tipadas após mutações. O recurso será definido com os requisitos de importação e indicadores.

Submeta uma fase por PR e aguarde a validação antes de iniciar a próxima. O [escopo funcional](../features/README.md) descreve o MVP e seus critérios de avaliação. O [plano de implantação](../deploy.md) registra a proposta sem Azure.

## Definição de Pronto

Cada PR precisa de código funcional, testes automatizados para o comportamento alterado e documentação correspondente em `docs/`. A CI executa instalação com lockfile congelado, verificação de formatação, lint, checagem de tipos, build e testes. Use o template de PR para registrar as evidências e valide o resultado da CI antes da integração.

Antes de cada commit, revise o diff e classifique os achados como **Blocker** (impede a entrega ou causa impacto crítico), **Major** (afeta um requisito ou fluxo importante), **Minor** (tem impacto localizado) ou **Nit** (ajuste pontual de clareza ou consistência). Corrija os achados, revise o diff atualizado e repita as verificações afetadas antes do commit. Registre o resultado da revisão na PR.
