import { z } from 'zod';

export const problemDetailsMediaType = 'application/problem+json';

const uriReference = z
  .string()
  .regex(/^(?:[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=-]|%[0-9a-fA-F]{2})+$/)
  .refine((value) => URL.canParse(value, 'https://example.invalid/'), {
    message: 'Expected a URI reference',
  });

export const fieldProblemSchema = z.object({
  path: z.string(),
  code: z.string().min(1),
  message: z.string().min(1),
});
export type FieldProblem = z.infer<typeof fieldProblemSchema>;

export const problemDetailsSchema = z.looseObject({
  type: uriReference.default('about:blank'),
  title: z.string().min(1),
  status: z.int().min(400).max(599),
  detail: z.string().optional(),
  instance: uriReference.optional(),
  errors: z.array(fieldProblemSchema).optional(),
});
export type ProblemDetails = z.infer<typeof problemDetailsSchema>;
