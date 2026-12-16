import { z } from 'zod';
import {
  createDataResponseSchema,
  createPaginatedResponseSchema,
  entityIdSchema,
  paginationQuerySchema,
} from './common.js';

const label = z.string().trim().min(1).max(250);
const name = z.string().trim().min(1).max(100);
const question = z.strictObject({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
  column: label,
  dimension: label,
  options: z.array(label).min(2).max(30),
  kind: z.enum(['single', 'multiple']),
});
const eligibilitySchema = z.strictObject({
  column: label,
  yes: z.union([label, z.array(label).min(1).max(10)]),
  no: label,
});

export const questionnaireSchema = z
  .strictObject({
    eligibility: eligibilitySchema,
    questions: z.array(question).min(1).max(40),
  })
  .superRefine(({ eligibility, questions }, context) => {
    const columns = new Set([eligibility.column]);
    const keys = new Set<string>();
    const accepted = [eligibility.yes].flat();
    if (
      new Set(accepted).size !== accepted.length ||
      accepted.includes(eligibility.no)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['eligibility', 'no'],
        message: 'Use distinct eligibility options',
      });
    }
    for (const [index, item] of questions.entries()) {
      if (columns.has(item.column) || keys.has(item.key)) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index],
          message: 'Use distinct keys and columns',
        });
      }
      if (
        new Set(item.options).size !== item.options.length ||
        (item.kind === 'multiple' &&
          item.options.some((option) => option.includes(', ')))
      ) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index, 'options'],
          message: 'Use distinct, unambiguous options',
        });
      }
      columns.add(item.column);
      keys.add(item.key);
    }
  });
export type Questionnaire = z.infer<typeof questionnaireSchema>;

export const agreementScale = [
  'Discordo totalmente',
  'Discordo parcialmente',
  'Nem concordo nem discordo',
  'Concordo parcialmente',
  'Concordo totalmente',
] as const;

export const importFileSchema = z.base64().min(4).max(80_000);
export const importColumnsRequestSchema = z.strictObject({
  file: importFileSchema,
});
export const importColumnsResponseSchema = createDataResponseSchema(
  z.array(label),
);

const importDetails = {
  name,
  questionnaire: questionnaireSchema,
};
export const createImportSchema = z.union([
  z.strictObject({ ...importDetails, csv: z.string().min(1).max(60_000) }),
  z.strictObject({ ...importDetails, file: importFileSchema }),
]);
export const renameImportSchema = z.strictObject({ name });
export const shareImportSchema = z.strictObject({
  sharedWithMembers: z.boolean(),
});
export const importListQuerySchema = paginationQuerySchema.extend({
  page: paginationQuerySchema.shape.page.pipe(z.int().max(1_000_000)),
  search: z.string().trim().max(100).default(''),
});

const batch = z.object({
  id: entityIdSchema,
  name,
  createdAt: z.iso.datetime({ offset: true }),
  totalRows: z.int().nonnegative(),
  eligibleRows: z.int().nonnegative(),
  sharedWithMembers: z.boolean(),
});
export type ImportBatch = z.infer<typeof batch>;
export const importBatchResponseSchema = createDataResponseSchema(batch);
export const importListResponseSchema = createPaginatedResponseSchema(batch);

const indicatorIdentity = z.object({
  key: z.string(),
  question: label,
  dimension: label,
});
const visibleIndicator = indicatorIdentity.extend({
  status: z.literal('visible'),
  format: z.literal('agreement_grouped').optional(),
  denominator: z.int().positive(),
  options: z.array(
    z.object({
      label,
      count: z.int().nonnegative(),
      percentage: z.number().min(0).max(100),
    }),
  ),
});
export const indicatorsResponseSchema = createDataResponseSchema(
  z.array(
    z.discriminatedUnion('status', [
      indicatorIdentity.extend({ status: z.literal('empty') }),
      indicatorIdentity.extend({ status: z.literal('suppressed') }),
      visibleIndicator,
    ]),
  ),
);

const sharedResearch = batch.pick({ id: true, name: true });
export const sharedResearchListSchema =
  createPaginatedResponseSchema(sharedResearch);
export const sharedResearchDetailSchema = createDataResponseSchema(
  sharedResearch.extend({ items: z.array(visibleIndicator) }),
);

export const researchReportResponseSchema = createDataResponseSchema(
  z.object({
    batch,
    eligibility: eligibilitySchema,
    items: indicatorsResponseSchema.shape.data,
  }),
);
