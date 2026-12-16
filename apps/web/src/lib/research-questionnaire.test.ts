import { describe, expect, it } from 'vitest';
import { matchResearchQuestionnaire } from './research-questionnaire';

const eligibility =
  '1. Você atua ou atuou profissionalmente em atividades relacionadas ao desenvolvimento de software?';
const agreement =
  'Avalie as afirmações abaixo de acordo com sua experiência profissional.';
const frequency =
  'Considerando sua experiência profissional, indique com que frequência ocorrem as situações abaixo.';
const headers = [
  'Carimbo de data/hora',
  eligibility,
  'Perfil',
  ...Array.from(
    { length: 22 },
    (_, index) => `${agreement} [Item fictício ${index + 1}]`,
  ),
  ...Array.from(
    { length: 2 },
    (_, index) => `${frequency} [Situação fictícia ${index + 1}]`,
  ),
  'Quais aspectos favorecem seu bem-estar?',
  'Comentários',
];

describe('TCC survey preset', () => {
  it('includes both participation options and selects only the grid questions', () => {
    const result = matchResearchQuestionnaire(headers);
    expect(result?.eligibility.yes).toEqual([
      'Sim, atualmente',
      'Sim, anteriormente',
    ]);
    expect(result?.questions).toHaveLength(24);
    expect(
      result?.questions.filter((question) =>
        question.options.includes('Nunca'),
      ),
    ).toHaveLength(2);
    expect(
      result?.questions.some((question) =>
        ['Perfil', 'Comentários'].includes(question.column),
      ),
    ).toBe(false);
  });

  it('keeps manual mapping available for different or incomplete exports', () => {
    expect(
      matchResearchQuestionnaire(
        headers.filter((header) => header !== eligibility),
      ),
    ).toBeUndefined();
    expect(matchResearchQuestionnaire(headers.slice(0, -3))).toBeUndefined();
  });
});
