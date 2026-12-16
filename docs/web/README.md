# Interface web

O frontend usa Next.js 16 com App Router, Ant Design e TanStack Query. A tela inicial oferece o acesso OIDC. O callback confirma a sessão e abre a área de trabalho, que exibe o perfil de acesso e permite salvar a preferência de idioma. A conta administrativa também pode gerenciar lotes e consultar os indicadores. [Guia de importação e indicadores](../features/imports.md)

| Rota             | Função                                                                   |
| ---------------- | ------------------------------------------------------------------------ |
| `/`              | Informações do projeto, entrada OIDC e acesso a uma sessão existente     |
| `/auth/callback` | Confirmação da sessão após retornar do provedor                          |
| `/workspace`     | Área autenticada com conta, idioma, encerramento de sessão e indicadores |

## Execução local

Use a raiz do repositório.

```bash
pnpm install --frozen-lockfile
pnpm --filter "@culturadev/web..." build
pnpm --filter @culturadev/web dev --hostname 127.0.0.1
```

A interface está em `http://127.0.0.1:3000`. Em desenvolvimento, o Next.js encaminha `/api/*` para `http://127.0.0.1:3001` por padrão. Para conectar outro backend, configure `CULTURADEV_API_ORIGIN` conforme `apps/web/.env.example`. Defina o valor no build da hospedagem. É aceito HTTPS ou HTTP em loopback. Configure `WEB_ORIGIN=http://127.0.0.1:3000` e `OIDC_REDIRECT_URI=http://127.0.0.1:3000/api/auth/oidc/callback` na API local e registre esse callback no provedor. [Guia da API](../api/README.md) · [Rewrites do Next.js](https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites)

Em produção, o callback OIDC deve referenciar a origem HTTPS pública da interface. O rewrite mantém as rotas de autenticação nessa origem para permitir o envio dos cookies e a validação do cabeçalho `Origin`.

## Sessão e idioma

- O JWT de acesso fica em memória. O navegador administra o cookie de refresh `HttpOnly`. Ao receber HTTP 401 numa chamada autenticada, o cliente tenta renovar e repete a chamada uma vez.
- Renovações concorrentes da mesma aba compartilham a promessa em andamento. Web Locks coordena abas da mesma origem e serializa a renovação e a saída. Em ambientes sem Web Locks, a coordenação fica limitada à aba. [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API)
- A saída solicita revogação no servidor e limpa os dados da sessão no cache. Um evento de armazenamento informa as outras abas quando o navegador permite compartilhá-lo. O evento contém apenas um identificador aleatório.
- O seletor do cabeçalho grava o idioma da interface em um cookie de preferência. A seção da conta também pode salvar o idioma no perfil da API. Ao carregar uma sessão sem escolha local, a interface adota o idioma salvo na conta. As requisições usam `Accept-Language` e `lang` com o idioma atual da interface. O documento HTML e os componentes do Ant Design acompanham a seleção.

## Verificação

```bash
pnpm verify
pnpm --filter @culturadev/web exec playwright install chromium
pnpm --filter @culturadev/web test:e2e
```

O Vitest verifica a renovação compartilhada, a repetição única após HTTP 401 e a saída com renovação em andamento. O Playwright inicia o Next.js em `127.0.0.1:4310` e uma API simulada em `127.0.0.1:4311`. Os testes de navegador passam pelo rewrite real e verificam login, cookies, preferência de idioma, abas concorrentes, foco por teclado e layout estreito. A CI executa as duas suítes.
