import { parseApiEnv } from '@culturadev/config';
import { z } from 'zod';

export const callbackPath = '/api/auth/oidc/callback';

const webUrl = z
  .url({ protocol: /^https?$/ })
  .transform((value) => new URL(value));
const signingKey = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/)
  .transform((value) => Buffer.from(value, 'base64url'));

const settingsSchema = z
  .object({
    DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
    WEB_ORIGIN: webUrl.refine((url) => url.href === url.origin + '/'),
    OIDC_ISSUER: webUrl.refine(
      (url) =>
        url.protocol === 'https:' &&
        !url.search &&
        !url.hash &&
        !url.username &&
        !url.password,
    ),
    OIDC_CLIENT_ID: z.string().trim().min(1),
    OIDC_CLIENT_SECRET: z.string().min(1),
    OIDC_REDIRECT_URI: webUrl.refine(
      (url) =>
        url.pathname === callbackPath &&
        !url.search &&
        !url.hash &&
        !url.username &&
        !url.password,
    ),
    AUTH_ACCESS_KEY: signingKey,
    AUTH_FLOW_KEY: signingKey,
  })
  .superRefine((settings, ctx) => {
    if (settings.AUTH_ACCESS_KEY.equals(settings.AUTH_FLOW_KEY)) {
      ctx.addIssue({
        code: 'custom',
        path: ['AUTH_FLOW_KEY'],
        message: 'Use a separate key for each purpose',
      });
    }
  });

export function readSettings(env: NodeJS.ProcessEnv) {
  const base = parseApiEnv(env);
  const config = settingsSchema.parse(env);

  for (const url of [config.WEB_ORIGIN, config.OIDC_REDIRECT_URI]) {
    if (
      url.protocol === 'http:' &&
      (base.NODE_ENV === 'production' ||
        !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    ) {
      throw new Error(
        'WEB_ORIGIN and OIDC_REDIRECT_URI require HTTPS outside loopback development',
      );
    }
  }
  return {
    ...base,
    ...config,
    secureCookies: config.OIDC_REDIRECT_URI.protocol === 'https:',
  };
}

export type Settings = ReturnType<typeof readSettings>;
