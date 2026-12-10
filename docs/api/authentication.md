# Autenticação, sessões e localização

## Fluxo de sessão

| Método e rota                 | Uso e resultado                                                                                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/auth/oidc/start`    | Gera estado, nonce e verificador PKCE, grava a transação em um cookie criptografado de cinco minutos e redireciona ao provedor.                                                             |
| `GET /api/auth/oidc/callback` | Verifica o Authorization Code, o estado, o nonce e a assinatura do ID token. Registra a identidade por emissor e subject, cria uma sessão e redireciona para `/auth/callback` na interface. |
| `POST /api/auth/refresh`      | Rotaciona o cookie de renovação e devolve `{ data: { accessToken, tokenType, expiresIn } }`.                                                                                                |
| `POST /api/auth/logout`       | Revoga a sessão associada ao cookie e o limpa. Devolve HTTP 204.                                                                                                                            |
| `GET /api/auth/me`            | Exige Bearer JWT e devolve `{ data: { id, role, locale } }`.                                                                                                                                |
| `PATCH /api/auth/me/locale`   | Exige Bearer JWT e grava uma preferência válida recebida como `{ locale }`.                                                                                                                 |
| `GET /api/auth/admin/access`  | Exige Bearer JWT e papel `admin`. Devolve `{ data: { allowed: true } }`.                                                                                                                    |

O callback redireciona para um caminho fixo da interface. A interface obtém o access token pelo endpoint de renovação e o usa em `Authorization: Bearer …`. A resposta do callback fica sem JWT na URL. O token vale por até cinco minutos e nunca ultrapassa a validade da sessão. A API valida assinatura, emissor, audiência e sessão a cada requisição protegida. [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html)

## Cookies e revogação

Os cookies de sessão são `HttpOnly` e `SameSite=Lax`, com `Secure` em HTTPS. Produção exige HTTPS. HTTP fica limitado a loopback fora de produção. O cookie de renovação usa o caminho `/api/auth`. Refresh e logout exigem `Origin` igual a `WEB_ORIGIN`; a interface usa `credentials: 'include'` nesses endpoints. Em hospedagem, encaminhe a API pela mesma origem pública do frontend e registre o callback dessa origem no provedor.

A sessão vence sete dias após o login. O banco guarda apenas o hash do token de renovação e mantém os hashes usados até a expiração da sessão. A reutilização de um token revoga toda a sessão, inclusive o acesso a rotas autenticadas com JWT emitido antes da revogação. A interface deve coordenar a renovação para evitar que chamadas simultâneas da mesma sessão sejam tratadas como reutilização. Em manutenção, a exclusão de sessões expiradas remove seus hashes em cascata.

## Papéis e identidades

Todo primeiro login recebe o papel `member`. O servidor consulta o papel atual no PostgreSQL. Use um tenant que limite quem pode entrar no projeto. A promoção para `admin` é uma operação do responsável pelo banco, depois de confirmar o identificador interno da conta. O retorno de `/me` contém o UUID interno, o papel e a preferência, sem expor o subject federado.

## Localização e erros

Para escolher o idioma, a API tenta `?lang=`, depois a preferência de uma sessão autenticada, depois `Accept-Language` com pesos e, por fim, `pt-BR`. Variantes regionais dos três idiomas são normalizadas. As respostas informam `Content-Language` e erros usam `application/problem+json`. Falhas de entrada retornam HTTP 422 com caminhos, códigos estáveis e mensagens traduzidas. Um Bearer JWT ausente, inválido ou revogado recebe HTTP 401. Uma sessão válida sem o papel necessário recebe HTTP 403. [Contrato de erros](contracts.md)

O callback devolve HTTP 400 quando o estado ou a identidade falha na validação. Uma resposta 5xx do provedor ou um timeout recebe HTTP 502. Após uma falha no callback, comece uma nova tentativa pela rota de início.
