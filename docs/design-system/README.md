# Design system

O CulturaDev usa um tema claro para leitura de formulários, tabelas e indicadores da pesquisa. O App Router carrega `culturadevTheme` de `@culturadev/ui-tokens` no `ConfigProvider` e usa o `AntdRegistry` para os estilos da primeira renderização. Use o contexto de `App` do Ant Design se integrar feedbacks que precisem herdar o tema. [Temas do Ant Design](https://ant.design/docs/react/customize-theme/?locale=en-US)

## Fundações

| Token                                                     | Valor                                                     | Uso                                                                 |
| --------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------- |
| `colors.canvas`, `colors.surface`                         | `#F5F7FA`, `#FFFFFF`                                      | Fundo da página e superfícies de conteúdo                           |
| `colors.text`, `colors.textSecondary`                     | `#16243A`, `#475569`                                      | Texto principal e secundário                                        |
| `colors.brand`, `colors.brandHover`, `colors.brandActive` | `#2245A3`, `#1D3986`, `#182E6D`                           | Ação principal e links nos estados padrão, hover e ativo            |
| `colors.onBrand`                                          | `#FFFFFF`                                                 | Texto de ações primárias preenchidas                                |
| `colors.border`, `colors.focus`                           | `#67758A`, `#2245A3`                                      | Limites de controles e indicador de foco                            |
| `colors.borderSubtle`                                     | `#D8DFE8`                                                 | Divisores decorativos                                               |
| `colors.success`, `colors.successBackground`              | `#176746`, `#E7F5EE`                                      | Texto e fundo de confirmação                                        |
| `colors.warning`, `colors.warningBackground`              | `#8B4B00`, `#FFF4DD`                                      | Texto e fundo de aviso                                              |
| `colors.error`, `colors.errorBackground`                  | `#A12434`, `#FDECEF`                                      | Texto e fundo de erro                                               |
| `colors.info`, `colors.infoBackground`                    | `#1D5699`, `#EAF3FF`                                      | Texto e fundo informativo                                           |
| `typography`                                              | Inter quando disponível, com fontes do sistema em seguida | Corpo de 14 px, texto auxiliar de 12 px e títulos de 20, 24 e 32 px |
| `spacing`                                                 | 4, 8, 12, 16, 24 e 32 px                                  | Espaço interno, entre campos ou entre seções                        |
| `radii`, `control`                                        | Raios de 4, 8 e 12 px, controle de 40 px e foco de 2 px   | Formulários e ações                                                 |

## Formulários

- Use rótulos persistentes e indique os campos obrigatórios. Associe ajuda e erro ao controle que eles descrevem.
- Preserve os valores após uma falha. Quando o envio for bloqueado, encaminhe o foco ao primeiro erro ou a um resumo que leve aos campos.
- Para a futura importação, informe o formato CSV antes da seleção. Apresente os erros por linha e coluna quando essas referências estiverem disponíveis, preservando a privacidade das respostas.

## Tabelas, filtros e indicadores

- Dê nomes claros às colunas e às ações por linha. Use estado acessível para ordenação e deixe itens por página e total visíveis.
- Mantenha filtros e paginação na URL. Ao aplicar ou limpar filtros, volte à primeira página.
- Mostre frequência, percentual e denominador válido por item. Ofereça uma leitura textual ou tabular para gráficos e respeite as regras de divulgação para grupos pequenos.

## Feedback e acessibilidade

| Estado               | Comportamento                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------ |
| Carregamento inicial | Use skeleton com dimensões próximas ao conteúdo e indique carregamento na região.                      |
| Atualização          | Preserve os dados existentes e sinalize a atualização sem mover o foco.                                |
| Vazio                | Explique se a base ainda está vazia ou se os filtros excluíram os resultados. Ofereça a ação adequada. |
| Erro                 | Descreva o problema e o próximo passo. Ofereça nova tentativa quando a falha for recuperável.          |
| Sucesso              | Confirme a ação perto do contexto e anuncie o feedback sem interromper a navegação.                    |

Combine cores com texto ou ícones rotulados. Use foco visível, navegação por teclado e contraste de pelo menos 4,5:1 para texto normal. Limites essenciais e indicadores de foco devem manter 3:1 contra as superfícies adjacentes. Os testes verificam as combinações do tema base, o link de salto por teclado, o foco e a largura da página de login em tela estreita. Ao adicionar componentes, valide também a navegação com leitor de tela. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

O workspace preserva a checagem estrita do tema com `satisfies ThemeConfig`. O compilador deixa de rechecar arquivos de declaração nesse workspace porque há incompatibilidades nas declarações transitivas do Ant Design sob `exactOptionalPropertyTypes`.
