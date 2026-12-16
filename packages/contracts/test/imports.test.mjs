import assert from 'node:assert/strict';
import { test } from 'node:test';
import { questionnaireSchema } from '@culturadev/contracts';

const eligibility = { column: 'Elegível', yes: 'Sim', no: 'Não' };
const question = {
  key: 'team',
  column: 'Equipe',
  dimension: 'Trabalho',
  kind: 'multiple',
  options: ['A', 'B'],
};

test('requires a unique mapping and an unambiguous list of options', () => {
  assert.equal(
    questionnaireSchema.safeParse({ eligibility, questions: [question] })
      .success,
    true,
  );
  for (const data of [
    { eligibility: { ...eligibility, no: 'Sim' }, questions: [question] },
    {
      eligibility: { ...eligibility, yes: ['Sim', 'Sim'] },
      questions: [question],
    },
    { eligibility, questions: [question, question] },
    { eligibility, questions: [{ ...question, options: ['A', 'A'] }] },
    { eligibility, questions: [{ ...question, options: ['A, B', 'C'] }] },
  ])
    assert.equal(questionnaireSchema.safeParse(data).success, false);

  assert.equal(
    questionnaireSchema.safeParse({
      eligibility,
      questions: [{ ...question, kind: 'single', options: ['A, B', 'C'] }],
    }).success,
    true,
  );
});
