import { agreementScale } from '@culturadev/contracts';
import type { Questionnaire } from '@culturadev/contracts';
import { CsvError, parse } from 'csv-parse/sync';
import { ApiProblem } from './problems.js';

type Field = { path: string; code: string };
type RecordWithInfo = { record: string[]; info: { lines: number } };
export type Answers = Record<string, string[]>;

export function decodeResearchFile(file: string) {
  const bytes = Buffer.from(file, 'base64');
  const utf16 =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? 'utf-16be'
        : undefined;
  try {
    if (utf16) return new TextDecoder(utf16, { fatal: true }).decode(bytes);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (error) {
      if (bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])))
        throw error;
      return new TextDecoder('windows-1252').decode(bytes);
    }
  } catch {
    throw new ApiProblem('invalid_csv', 422, [
      { path: 'csv', code: 'csv_structure' },
    ]);
  }
}

function readRecords(csv: string) {
  let records: RecordWithInfo[];
  try {
    // The sync parser's types do not describe the record wrapper produced by info: true.
    records = parse(csv, {
      bom: true,
      info: true,
      trim: true,
      skip_empty_lines: true,
      max_record_size: 16_384,
    }) as unknown as RecordWithInfo[];
  } catch (error) {
    if (!(error instanceof CsvError)) throw error;
    throw new ApiProblem('invalid_csv', 422, [
      { path: `csv.${error.lines ?? 1}`, code: 'csv_structure' },
    ]);
  }

  const [first, ...rows] = records;
  if (!first || rows.length === 0 || rows.length > 2000) {
    throw new ApiProblem('invalid_csv', 422, [
      { path: 'csv', code: 'csv_row_count' },
    ]);
  }

  const header = first.record.map((value) => value.trim());
  if (new Set(header).size !== header.length) {
    throw new ApiProblem('invalid_csv', 422, [
      { path: `csv.${first.info.lines}`, code: 'csv_duplicate_header' },
    ]);
  }

  return { header, rows, headerLine: first.info.lines };
}

export function researchColumns(csv: string) {
  return readRecords(csv).header.filter(
    (column) =>
      column.length > 0 && column.length <= 250 && !column.includes('\0'),
  );
}

export function parseResearchCsv(csv: string, questionnaire: Questionnaire) {
  const { header, rows, headerLine } = readRecords(csv);
  const fields: Field[] = [];
  const columns = [
    questionnaire.eligibility.column,
    ...questionnaire.questions.map((item) => item.column),
  ];
  const positions = new Map(
    columns.map((column) => [column, header.indexOf(column)]),
  );
  for (const [column, index] of positions) {
    if (index < 0)
      fields.push({
        path: `csv.${headerLine}.${column}`,
        code: 'csv_missing_column',
      });
  }
  if (fields.length) throw new ApiProblem('invalid_csv', 422, fields);

  const accepted: { row_number: number; answers: Answers }[] = [];
  const { eligibility, questions } = questionnaire;
  const eligibleOptions = new Set([eligibility.yes].flat());
  for (const { record, info } of rows) {
    const read = (column: string) =>
      record[positions.get(column)!]?.trim() ?? '';
    const eligible = read(eligibility.column);
    if (eligible === eligibility.no) continue;
    if (!eligibleOptions.has(eligible)) {
      fields.push({
        path: `csv.${info.lines}.${positions.get(eligibility.column)! + 1}`,
        code: 'csv_unknown_eligibility',
      });
      if (fields.length >= 30) break;
      continue;
    }

    const answers: [string, string[]][] = [];
    for (const item of questions) {
      const cell = read(item.column);
      if (!cell) continue;
      const selections =
        item.kind === 'multiple'
          ? cell.split(', ').map((value) => value.trim())
          : [cell];
      if (selections.some((value) => !item.options.includes(value))) {
        fields.push({
          path: `csv.${info.lines}.${positions.get(item.column)! + 1}`,
          code: 'csv_unknown_option',
        });
      } else {
        answers.push([item.key, [...new Set(selections)]]);
      }
    }
    accepted.push({
      row_number: info.lines,
      answers: Object.fromEntries(answers),
    });
    if (fields.length >= 30) break;
  }
  if (fields.length)
    throw new ApiProblem('invalid_csv', 422, fields.slice(0, 30));
  return { total: rows.length, accepted };
}

export function summarize(questionnaire: Questionnaire, records: Answers[]) {
  return questionnaire.questions.map((item) => {
    const counts = new Map(item.options.map((option) => [option, 0]));
    let denominator = 0;
    for (const record of records) {
      const selected = Object.hasOwn(record, item.key)
        ? record[item.key]
        : undefined;
      if (!selected?.length) continue;
      denominator++;
      for (const option of selected)
        counts.set(option, (counts.get(option) ?? 0) + 1);
    }

    const identity = {
      key: item.key,
      question: item.column,
      dimension: item.dimension,
    };
    if (denominator === 0) return { ...identity, status: 'empty' as const };
    const agreementGrouped =
      item.kind === 'single' &&
      item.options.length === agreementScale.length &&
      agreementScale.every((option) => counts.has(option));
    const frequency = (label: string) => counts.get(label) ?? 0;
    const distribution = agreementGrouped
      ? new Map([
          [
            'Discorda',
            frequency(agreementScale[0]) + frequency(agreementScale[1]),
          ],
          ['Neutro', frequency(agreementScale[2])],
          [
            'Concorda',
            frequency(agreementScale[3]) + frequency(agreementScale[4]),
          ],
        ])
      : counts;
    if (
      denominator < 5 ||
      [...distribution.values()].some((count) => count > 0 && count < 5)
    ) {
      return { ...identity, status: 'suppressed' as const };
    }
    const options = [...distribution].map(([label, count]) => ({
      label,
      count,
      percentage: Math.round((count / denominator) * 10_000) / 100,
    }));
    return {
      ...identity,
      status: 'visible' as const,
      ...(agreementGrouped ? { format: 'agreement_grouped' as const } : {}),
      denominator,
      options,
    };
  });
}
