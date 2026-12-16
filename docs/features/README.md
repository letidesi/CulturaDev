# Escopo funcional do CulturaDev

A coleta via Google Forms já foi encerrada. O MVP recebe as respostas exportadas em CSV, valida o arquivo, armazena os registros aceitos em PostgreSQL e exibe indicadores agregados. A pesquisa aborda profissionais com atuação atual ou anterior no desenvolvimento de software.

| Fluxo              | Critério de avaliação                                                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Importar e validar | Aceitar CSV compatível com o instrumento de coleta e informar quais regras impediram a importação de arquivos inválidos.                                                                                           |
| Persistir          | Conservar respostas aceitas e evitar registros inconsistentes quando a importação falhar.                                                                                                                          |
| Calcular           | Usar as respostas válidas de cada item como denominador. Em múltipla seleção, dividir a frequência de cada opção pelo total de participantes que responderam à pergunta. A soma dos percentuais pode superar 100%. |
| Apresentar         | Mostrar frequências e percentuais por dimensão, respeitando o critério de elegibilidade e apresentando o total de respostas válidas.                                                                               |
| Proteger           | Limitar o acesso a importações e dados individuais. Aplicar regras para evitar exposição indireta por recortes de grupos pequenos.                                                                                 |

Os indicadores descrevem as respostas do grupo pesquisado. A avaliação técnica verificará os fluxos com resultados esperados e observados para arquivos válidos e inválidos, persistência, cálculo e painel.

O modelo de importação e as regras de divulgação dependem do dicionário do questionário. Nos testes e na demonstração pública, use dados sintéticos. Mantenha o CSV real e as respostas abertas fora das prévias públicas. Se precisar guardar uma cópia local no diretório do projeto, use `research-data/`, que é ignorado pelo Git.

Consulte o [guia de importação, lotes e indicadores](imports.md) para validar o fluxo e preparar o dicionário.
