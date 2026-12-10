import { z } from 'zod';
import {
  createDataResponseSchema,
  entityIdSchema,
  localeSchema,
} from './common.js';

export const authRoleSchema = z.enum(['member', 'admin']);
export type AuthRole = z.infer<typeof authRoleSchema>;

export const sessionUserSchema = z.object({
  id: entityIdSchema,
  role: authRoleSchema,
  locale: localeSchema.nullable(),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

export const sessionUserResponseSchema =
  createDataResponseSchema(sessionUserSchema);
export const updateLocaleSchema = z.strictObject({ locale: localeSchema });

export const authTokenResponseSchema = createDataResponseSchema(
  z.object({
    accessToken: z.string().min(1),
    tokenType: z.literal('Bearer'),
    expiresIn: z.int().positive(),
  }),
);
export type AuthTokenResponse = z.infer<typeof authTokenResponseSchema>;
