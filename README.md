# CulturaDev

O CulturaDev é o sistema web do TCC de Engenharia de Software sobre cultura de trabalho, dinâmicas organizacionais e bem-estar no desenvolvimento de software. Ele foi proposto para importar o CSV do questionário já aplicado no Google Forms, validar e armazenar as respostas e apresentar frequências e percentuais agregados.

O painel terá finalidade exploratória e informativa. Os resultados descrevem as percepções do grupo pesquisado. As dimensões incluem carga de trabalho, comunicação, liderança, autonomia, reconhecimento e equilíbrio entre vida pessoal e profissional.

## Estado do projeto

A fundação do monorepo inclui a configuração compartilhada, a validação de variáveis da futura API e os comandos de qualidade. Os diretórios da API, da interface, dos contratos e dos tokens reservam os limites das próximas etapas.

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

`pnpm build` compila a configuração para `packages/config/dist/`. `pnpm test` também dispara o build necessário e aplica os limiares de cobertura. As instruções para iniciar os servidores serão incluídas junto com cada aplicativo.

## Documentação

- [RFC-001 e fluxo de PR](docs/rfcs/RFC-001-monorepo-architecture.md)
- [Publicação de branches](docs/publish-branch.md)
- [API e configuração de ambiente](docs/api/README.md)
- [Planejamento do design system](docs/design-system/README.md)
- [Escopo e avaliação funcional do TCC](docs/features/README.md)
- [Plano de implantação sem Azure](docs/deploy.md)

Projeto acadêmico de Letícia Desiderio, Engenharia de Software, UNINTER. Licença [MIT](LICENSE).
