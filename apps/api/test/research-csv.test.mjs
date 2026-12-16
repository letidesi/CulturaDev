import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { agreementScale } from '@culturadev/contracts';
import {
  decodeResearchFile,
  parseResearchCsv,
  summarize,
} from '../dist/research-csv.js';

test('decodes original bytes in UTF-8, UTF-16 with BOM and Windows-1252', () => {
  const csv = 'Atuação,Equipe\nSim,A';
  const littleEndian = Buffer.from('\uFEFF' + csv, 'utf16le');
  for (const bytes of [
    Buffer.from(csv),
    Buffer.from('\uFEFF' + csv),
    littleEndian,
    Buffer.from(littleEndian).swap16(),
    Buffer.from(csv, 'latin1'),
  ]) {
    assert.equal(decodeResearchFile(bytes.toString('base64')), csv);
  }
  assert.throws(
    () =>
      decodeResearchFile(
        Buffer.from([0xef, 0xbb, 0xbf, 0xff]).toString('base64'),
      ),
    { code: 'invalid_csv' },
  );
});

const questionnaire = {
  eligibility: { column: 'Atuação', yes: 'Sim', no: 'Não' },
  questions: [
    {
      key: 'team',
      column: 'Equipe',
      dimension: 'Trabalho',
      kind: 'single',
      options: ['A', 'B'],
    },
  ],
};

test('includes both current and former software professionals', () => {
  const rules = {
    ...questionnaire,
    eligibility: {
      column: 'Atuação',
      yes: ['Sim, atualmente', 'Sim, anteriormente'],
      no: 'Não',
    },
  };
  const csv =
    'Atuação,Equipe\n"Sim, atualmente",A\n"Sim, anteriormente",B\nNão,';
  const result = parseResearchCsv(csv, rules);
  assert.equal(result.total, 3);
  assert.deepEqual(
    result.accepted.map(({ answers }) => answers.team),
    [['A'], ['B']],
  );
});

test('applies the privacy threshold after grouping an agreement scale', () => {
  const rules = {
    ...questionnaire,
    questions: [
      { ...questionnaire.questions[0], options: [...agreementScale].reverse() },
    ],
  };
  const records = [2, 3, 0, 4, 1].flatMap((count, index) =>
    Array.from({ length: count }, () => ({ team: [agreementScale[index]] })),
  );
  assert.deepEqual(summarize(rules, [...records, {}])[0], {
    key: 'team',
    question: 'Equipe',
    dimension: 'Trabalho',
    status: 'visible',
    format: 'agreement_grouped',
    denominator: 10,
    options: [
      { label: 'Discorda', count: 5, percentage: 50 },
      { label: 'Neutro', count: 0, percentage: 0 },
      { label: 'Concorda', count: 5, percentage: 50 },
    ],
  });
  assert.deepEqual(
    summarize(rules, [...records, { team: [agreementScale[2]] }])[0],
    {
      key: 'team',
      question: 'Equipe',
      dimension: 'Trabalho',
      status: 'suppressed',
    },
  );
});

test('rejects malformed records and mismatched questionnaires', () => {
  for (const [csv, path, code] of [
    ['Atuação,Equipe\nSim,"A', 'csv.2', 'csv_structure'],
    ['Atuação,Equipe', 'csv', 'csv_row_count'],
    ['Atuação,Equipe,Equipe\nSim,A,B', 'csv.1', 'csv_duplicate_header'],
    ['Atuação,Outra\nSim,A', 'csv.1.Equipe', 'csv_missing_column'],
    ['Atuação,Equipe\nTalvez,A', 'csv.2.1', 'csv_unknown_eligibility'],
  ]) {
    assert.throws(() => parseResearchCsv(csv, questionnaire), {
      code: 'invalid_csv',
      fields: [{ path, code }],
    });
  }
});

test('keeps physical line numbers with multiline records and ignores unmapped text', () => {
  assert.deepEqual(
    parseResearchCsv(
      'Atuação,Equipe,Texto\nSim,A,"linha\nseguinte"\nNão,X,',
      questionnaire,
    ),
    {
      total: 2,
      accepted: [{ row_number: 3, answers: { team: ['A'] } }],
    },
  );
});
