import type { Questionnaire } from '@culturadev/contracts';

export const demoQuestionnaire = {
  eligibility: {
    column: 'Atuação em desenvolvimento de software',
    yes: 'Sim',
    no: 'Não',
  },
  questions: [
    {
      key: 'communication',
      column: 'A comunicação na equipe é clara?',
      dimension: 'Comunicação',
      kind: 'single',
      options: ['Concordo', 'Discordo'],
    },
    {
      key: 'support',
      column: 'Quais apoios você identifica?',
      dimension: 'Apoio da equipe',
      kind: 'multiple',
      options: ['Equipe', 'Liderança'],
    },
  ],
} satisfies Questionnaire;

export const demoCsv = [
  'Atuação em desenvolvimento de software,A comunicação na equipe é clara?,Quais apoios você identifica?',
  ...Array(5).fill('Sim,Concordo,"Equipe, Liderança"'),
  ...Array(5).fill('Sim,Discordo,Equipe'),
  'Não,,',
].join('\n');
