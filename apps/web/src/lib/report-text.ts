export const reportText = {
  'pt-BR': {
    open: 'Abrir relatório',
    title: 'Relatório da pesquisa',
    print: 'Imprimir ou salvar PDF',
    back: 'Voltar aos indicadores',
    missing: 'Selecione uma importação para abrir o relatório.',
    restricted: 'O relatório requer acesso de administrador.',
    notFound: 'Esta importação não está disponível.',
    imported: 'Data da importação',
    method: 'Metodologia',
    eligibility: 'Pergunta de elegibilidade',
    included: 'Respostas incluídas',
    excluded: 'Resposta excluída',
    calculation:
      'O percentual é a contagem da opção dividida pelo total de respostas válidas da pergunta. Células vazias ficam fora desse total. Em perguntas de múltipla seleção, a soma pode ultrapassar 100%.',
    groups:
      'Na escala de concordância, as opções parcial e total são reunidas em Discorda e Concorda. A opção intermediária é apresentada como Neutro.',
    results: 'Resultados por tema',
  },
  en: {
    open: 'Open report',
    title: 'Research report',
    print: 'Print or save PDF',
    back: 'Back to indicators',
    missing: 'Select an import to open the report.',
    restricted: 'The report requires administrator access.',
    notFound: 'This import is unavailable.',
    imported: 'Import date',
    method: 'Methodology',
    eligibility: 'Eligibility question',
    included: 'Included answers',
    excluded: 'Excluded answer',
    calculation:
      'Percentages divide each option count by the number of valid responses to the question. Blank cells are excluded. Percentages for multiple-choice questions may add up to more than 100%.',
    groups:
      'Partial and strong agreement or disagreement are combined in the corresponding groups. The middle option is shown as neutral.',
    results: 'Results by topic',
  },
  es: {
    open: 'Abrir informe',
    title: 'Informe de investigación',
    print: 'Imprimir o guardar PDF',
    back: 'Volver a los indicadores',
    missing: 'Selecciona una importación para abrir el informe.',
    restricted: 'El informe requiere acceso de administrador.',
    notFound: 'Esta importación no está disponible.',
    imported: 'Fecha de importación',
    method: 'Metodología',
    eligibility: 'Pregunta de elegibilidad',
    included: 'Respuestas incluidas',
    excluded: 'Respuesta excluida',
    calculation:
      'El porcentaje divide el recuento de cada opción entre las respuestas válidas de la pregunta. Las celdas vacías quedan fuera. En preguntas de selección múltiple, los porcentajes pueden sumar más del 100%.',
    groups:
      'La escala reúne el acuerdo y el desacuerdo parcial y total en sus respectivos grupos. La opción intermedia aparece como neutral.',
    results: 'Resultados por tema',
  },
} as const;
