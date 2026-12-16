# CulturaDev

O CulturaDev é o sistema web do TCC de Engenharia de Software sobre cultura de trabalho, dinâmicas organizacionais e bem-estar no desenvolvimento de software. Ele foi proposto para importar o CSV do questionário já aplicado no Google Forms, validar e armazenar as respostas e apresentar frequências e percentuais agregados.

O painel terá finalidade exploratória e informativa. Os resultados descrevem as percepções do grupo pesquisado. As dimensões incluem carga de trabalho, comunicação, liderança, autonomia, reconhecimento e equilíbrio entre vida pessoal e profissional.

## Estado do projeto

O monorepo inclui configuração compartilhada, contratos de API, chaves de cache, tema Ant Design, uma API NestJS e uma interface Next.js para login, sessão e preferências. Administradores podem importar um CSV com o dicionário do questionário e gerenciar lotes e indicadores. A interface inclui uma demonstração com dados sintéticos.

## Arquitetura

| Diretório            | Responsabilidade                                             |
| -------------------- | ------------------------------------------------------------ |
| `apps/api`           | API Node.js/TypeScript e acesso a PostgreSQL                 |
| `apps/web`           | Next.js App Router, Ant Design e TanStack React Query        |
| `packages/config`    | ESLint, Prettier, base TypeScript e validação de ambiente    |
| `packages/contracts` | Schemas Zod, DTOs, tipos e chaves de consulta compartilhadas |
| `packages/ui-tokens` | Tokens visuais e tema Ant Design                             |

## Desenvolvimento

Instale Node.js 26 LTS com o patch mais recente da linha e pnpm 10.30.0. Use a raiz do repositório para executar:

```bash
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm test
```

`pnpm build` compila os workspaces implementados. `pnpm test` também dispara o build necessário e aplica os limiares de cobertura nos pacotes que os definem. Consulte o [guia da API](docs/api/README.md) para preparar PostgreSQL e OIDC e o [guia web](docs/web/README.md) para iniciar a interface e executar os testes de navegador.

## Documentação

- [RFC-001 e fluxo de PR](docs/rfcs/RFC-001-monorepo-architecture.md)
- [Publicação de branches](docs/publish-branch.md)
- [API e configuração de ambiente](docs/api/README.md)
- [Autenticação, sessões e localização](docs/api/authentication.md)
- [Contratos de API e cache](docs/api/contracts.md)
- [Design system](docs/design-system/README.md)
- [Interface web, sessão e testes de navegador](docs/web/README.md)
- [Escopo e avaliação funcional do TCC](docs/features/README.md)
- [Importação CSV, gestão de lotes e indicadores](docs/features/imports.md)
- [Plano de implantação sem Azure](docs/deploy.md)

Projeto acadêmico de Letícia Desiderio, Engenharia de Software, UNINTER. Licença [MIT](LICENSE).
