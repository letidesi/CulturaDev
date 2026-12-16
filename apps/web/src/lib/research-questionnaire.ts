import type { Questionnaire } from '@culturadev/contracts';

const eligibility = {
  column:
    '1. Você atua ou atuou profissionalmente em atividades relacionadas ao desenvolvimento de software?',
  yes: ['Sim, atualmente', 'Sim, anteriormente'],
  no: 'Não',
};

const agreement = [
  'Discordo totalmente',
  'Discordo parcialmente',
  'Nem concordo nem discordo',
  'Concordo parcialmente',
  'Concordo totalmente',
];
const frequency = [
  'Nunca',
  'Raramente',
  'Às vezes',
  'Frequentemente',
  'Sempre',
];

const agreementPrompt =
  'Avalie as afirmações abaixo de acordo com sua experiência profissional.';
const frequencyPrompt =
  'Considerando sua experiência profissional, indique com que frequência ocorrem as situações abaixo.';

export function questionTitle(question: string) {
  if (
    question.startsWith(agreementPrompt) ||
    question.startsWith(frequencyPrompt)
  ) {
    return /\[([^\]]+)\]$/.exec(question)?.[1] ?? question;
  }
  return question;
}

const sections = [
  [
    /prazos|demandas e prioridades|mudanças de prioridade|alterações de requisitos|ritmo de trabalho/i,
    'Organização e carga de trabalho',
  ],
  [
    /horário habitual|equilíbrio|descanso/i,
    'Equilíbrio entre trabalho e vida pessoal',
  ],
  [/decisões|autonomia/i, 'Autonomia e participação'],
  [
    /comunicação clara|expressar dúvidas|opiniões diferentes|erros e dificuldades|apoio dos integrantes/i,
    'Comunicação e apoio da equipe',
  ],
  [
    /liderança|reconhecido|feedbacks|relato problemas|aprendizado/i,
    'Liderança e desenvolvimento',
  ],
] as const;

export function matchResearchQuestionnaire(
  headers: readonly string[],
): Questionnaire | undefined {
  if (!headers.includes(eligibility.column)) return;

  const questions = headers.flatMap((column, index) => {
    const item = /\[([^\]]+)\]$/.exec(column)?.[1];
    if (!item) return [];
    const isAgreement = column.startsWith(agreementPrompt);
    const isFrequency = column.startsWith(frequencyPrompt);
    if (!isAgreement && !isFrequency) return [];
    return [
      {
        key: `research_${index + 1}`,
        column,
        kind: 'single' as const,
        options: isAgreement ? agreement : frequency,
        dimension:
          sections.find(([pattern]) => pattern.test(item))?.[1] ?? 'Bem-estar',
      },
    ];
  });
  if (
    questions.length !== 24 ||
    questions.filter((question) => question.options === frequency).length !== 2
  )
    return;
  return { eligibility, questions };
}
