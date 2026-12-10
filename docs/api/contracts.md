# Contratos de API e cache

## Tipos compartilhados

Importe de `@culturadev/contracts`. Valide entradas HTTP com os schemas Zod e use os tipos inferidos para o código interno. Preserve os tipos das entidades no pacote à medida que os domínios forem implementados.

| Exportação                            | Uso                                                                                                                                                                           |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `localeSchema`, `Locale`              | Idiomas suportados, com tags canônicas `pt-BR`, `en` e `es`.                                                                                                                  |
| `entityIdSchema`, `EntityId`          | Validação de UUID para recursos que usam esse identificador.                                                                                                                  |
| `paginationQuerySchema`               | Entrada de consulta que aceita números ou texto decimal. Omissões usam página 1 e 20 itens. O máximo é 100 itens por página.                                                  |
| `paginationSchema`, `Pagination`      | Paginação normalizada com `page` e `pageSize` numéricos.                                                                                                                      |
| `createDataResponseSchema(item)`      | Sucesso com `{ data }` validado pelo schema do item.                                                                                                                          |
| `createPaginatedResponseSchema(item)` | Sucesso com `{ data: [], pagination: { page, pageSize, total } }`. `total` conta todos os itens que correspondem aos filtros. Uma página além do fim devolve uma lista vazia. |

## Problem Details

Em erros da aplicação, envie `application/problem+json` e mantenha o campo `status` igual ao código HTTP. O schema do CulturaDev exige `title` e `status` entre 400 e 599 e usa `about:blank` quando `type` é omitido. `type` identifica a categoria de erro. `instance`, quando usado, identifica a ocorrência. Use URIs estáveis e trate essas referências como identificadores. `detail` pode explicar como corrigir a ocorrência em linguagem adequada ao idioma negociado. [RFC 7807](https://www.rfc-editor.org/rfc/rfc7807.html) · [RFC 9457, especificação sucessora](https://www.rfc-editor.org/rfc/rfc9457.html)

O campo opcional `errors` contém erros por campo com `path`, `code` e `message`. Use caminhos pontuados e inclua índices quando precisar identificar um campo em uma lista. Use o caminho vazio para um erro que se aplica à entrada inteira. Preserve `code` entre traduções. Extensões nas respostas são permitidas. Evite incluir valores importados, respostas individuais, segredos ou detalhes internos da aplicação.

```json
{
  "type": "urn:culturadev:problem:validation",
  "title": "Dados inválidos",
  "status": 422,
  "detail": "Confira os campos indicados e tente novamente.",
  "errors": [
    {
      "path": "page",
      "code": "too_small",
      "message": "Informe uma página a partir de 1."
    }
  ]
}
```

## Chaves de consulta

Use um nome estável e único por recurso. Passe a mesma paginação, o idioma efetivo e os filtros normalizados usados na requisição. Os filtros aceitam valores escalares JSON ou arrays desses valores. A fábrica rejeita números que seriam serializados como `null`. Quando a ordem de um filtro múltiplo não altera a requisição, ordene e deduplique os valores antes de montar tanto a chave quanto a URL.

```ts
import { createQueryKeys, paginationQuerySchema } from '@culturadev/contracts';

const imports = createQueryKeys('imports');
const pagination = paginationQuerySchema.parse({ page: '2' });
const queryKey = imports.list(pagination, 'pt-BR', { status: 'pending' });
```

Use `lists()` para invalidar todas as listas de um recurso, `detailById(id)` para invalidar todos os idiomas de um item e `all` para invalidar todo o recurso. Após uma mutação, retorne a promessa de `invalidateQueries` em `onSuccess` quando o fluxo precisar aguardar a atualização. Limpe dados protegidos do cache ao trocar de sessão. [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/guides/invalidations-from-mutations)
