import {
  authTokenResponseSchema,
  problemDetailsSchema,
  sessionUserResponseSchema,
} from '@culturadev/contracts';
import type { Locale, ProblemDetails } from '@culturadev/contracts';
import type { z } from 'zod';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem?: ProblemDetails,
  ) {
    super('API request failed with status ' + status);
  }
}

export type WithSessionLock = <Result>(
  work: () => Promise<Result>,
) => Promise<Result>;

type Options = {
  locale: () => Locale;
  fetcher?: typeof fetch;
  withSessionLock: WithSessionLock;
};

type ApiPath = `/api/${string}`;

function localApiUrl(path: ApiPath): URL {
  const origin = 'https://web.example.invalid';
  const url = new URL(path, origin);
  if (url.origin !== origin || !url.pathname.startsWith('/api/')) {
    throw new Error('Expected a local API path.');
  }
  return url;
}

export function createApiClient({
  locale,
  fetcher = globalThis.fetch,
  withSessionLock,
}: Options) {
  let accessToken: string | undefined;
  let refreshInFlight: Promise<string> | undefined;
  let logoutInFlight: Promise<void> | undefined;
  let sessionEpoch = 0;

  function assertSession(epoch: number) {
    if (epoch !== sessionEpoch || logoutInFlight) throw new ApiError(401);
  }

  async function send(url: URL, options: RequestInit, token?: string) {
    const language = locale();
    url.searchParams.set('lang', language);

    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json, application/problem+json');
    headers.set('Accept-Language', language);
    if (token) headers.set('Authorization', 'Bearer ' + token);

    const timeout = AbortSignal.timeout(12_000);
    const signal = options.signal
      ? AbortSignal.any([timeout, options.signal])
      : timeout;
    return fetcher(url.pathname + url.search, {
      ...options,
      headers,
      signal,
      credentials: 'include',
      cache: 'no-store',
      redirect: 'error',
    });
  }

  async function failure(response: Response) {
    if (
      response.headers.get('content-type')?.includes('application/problem+json')
    ) {
      const payload: unknown = await response.json().catch(() => undefined);
      const parsed = problemDetailsSchema.safeParse(payload);
      if (parsed.success && parsed.data.status === response.status) {
        return new ApiError(response.status, parsed.data);
      }
    }
    return new ApiError(response.status);
  }

  function renew(epoch: number): Promise<string> {
    assertSession(epoch);
    if (!refreshInFlight) {
      refreshInFlight = withSessionLock(async () => {
        assertSession(epoch);
        const response = await send(localApiUrl('/api/auth/refresh'), {
          method: 'POST',
        });
        assertSession(epoch);
        if (!response.ok) {
          if (response.status === 401) accessToken = undefined;
          throw await failure(response);
        }
        const { data } = authTokenResponseSchema.parse(await response.json());
        assertSession(epoch);
        accessToken = data.accessToken;
        return accessToken;
      }).finally(() => {
        refreshInFlight = undefined;
      });
    }
    return refreshInFlight;
  }

  async function request<Schema extends z.ZodType>(
    path: ApiPath,
    schema: Schema,
    options: RequestInit = {},
  ): Promise<z.output<Schema>> {
    const url = localApiUrl(path);
    options.signal?.throwIfAborted();
    const epoch = sessionEpoch;
    assertSession(epoch);
    const token = accessToken ?? (await renew(epoch));
    assertSession(epoch);
    let response = await send(url, options, token);

    if (response.status === 401) {
      options.signal?.throwIfAborted();
      assertSession(epoch);
      const nextToken =
        accessToken && accessToken !== token ? accessToken : await renew(epoch);
      assertSession(epoch);
      response = await send(url, options, nextToken);
    }

    assertSession(epoch);
    if (!response.ok) throw await failure(response);
    const payload = schema.parse(await response.json());
    assertSession(epoch);
    return payload;
  }

  function clearSession() {
    sessionEpoch += 1;
    accessToken = undefined;
  }

  function logout() {
    if (!logoutInFlight) {
      clearSession();
      const previousRefresh = refreshInFlight;
      logoutInFlight = (async () => {
        await previousRefresh?.catch(() => undefined);
        await withSessionLock(async () => {
          const response = await send(localApiUrl('/api/auth/logout'), {
            method: 'POST',
          });
          if (!response.ok) throw await failure(response);
        });
      })().finally(() => {
        logoutInFlight = undefined;
      });
    }
    return logoutInFlight;
  }

  return {
    request,
    clearSession,
    logout,
    currentUser: async (signal: AbortSignal) => {
      try {
        return (
          await request('/api/auth/me', sessionUserResponseSchema, { signal })
        ).data;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
  };
}
