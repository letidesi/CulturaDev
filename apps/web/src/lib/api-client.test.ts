import { sessionUserResponseSchema } from '@culturadev/contracts';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './api-client';

const user = {
  id: '6e27afa3-1fa1-48a0-88d9-1905bf540cef',
  role: 'member',
  locale: 'en',
};
const profile = () => Response.json({ data: user });
const tokens = (value: string) =>
  Response.json({
    data: { accessToken: value, tokenType: 'Bearer', expiresIn: 300 },
  });
const unauthorized = () =>
  Response.json(
    {
      type: 'urn:culturadev:problem:auth_required',
      title: 'Authentication required',
      status: 401,
    },
    { status: 401, headers: { 'Content-Type': 'application/problem+json' } },
  );

function testClient() {
  const fetcher = vi.fn<typeof fetch>();
  const client = createApiClient({
    locale: () => 'en',
    fetcher,
    withSessionLock: async (work) => work(),
  });
  return { client, fetcher };
}

describe('API session client', () => {
  it('rejects a path that resolves outside the API before touching the session', async () => {
    const { client, fetcher } = testClient();

    await expect(
      client.request('/api/../outside', sessionUserResponseSchema),
    ).rejects.toThrow('Expected a local API path.');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('does not rotate a refresh cookie for an already cancelled query', async () => {
    const { client, fetcher } = testClient();
    const controller = new AbortController();
    controller.abort();

    await expect(client.currentUser(controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('shares an initial refresh and sends cookies, bearer and effective locale', async () => {
    const { client, fetcher } = testClient();
    fetcher
      .mockResolvedValueOnce(tokens('access-fixture'))
      .mockImplementation(async () => profile());

    const signal = new AbortController().signal;
    const results = await Promise.all([
      client.currentUser(signal),
      client.currentUser(signal),
    ]);

    expect(results).toEqual([user, user]);
    expect(fetcher).toHaveBeenCalledTimes(3);
    const [url, options] = fetcher.mock.calls[0]!;
    expect(url).toBe('/api/auth/refresh?lang=en');
    expect(options).toMatchObject({
      credentials: 'include',
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
    });
    expect(new Headers(options?.headers).get('Accept-Language')).toBe('en');
    expect(new Headers(options?.headers).get('Authorization')).toBeNull();
    for (const [path, requestOptions] of fetcher.mock.calls.slice(1)) {
      expect(path).toBe('/api/auth/me?lang=en');
      expect(new Headers(requestOptions?.headers).get('Authorization')).toBe(
        'Bearer access-fixture',
      );
    }
  });

  it('retries an authenticated mutation once after renewing the access token', async () => {
    const { client, fetcher } = testClient();
    fetcher
      .mockResolvedValueOnce(tokens('old-fixture'))
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(tokens('new-fixture'))
      .mockResolvedValueOnce(profile());
    const body = JSON.stringify({ locale: 'en' });

    await expect(
      client.request('/api/auth/me/locale', sessionUserResponseSchema, {
        method: 'PATCH',
        body,
      }),
    ).resolves.toEqual({ data: user });

    expect(fetcher.mock.calls.map(([path]) => path)).toEqual([
      '/api/auth/refresh?lang=en',
      '/api/auth/me/locale?lang=en',
      '/api/auth/refresh?lang=en',
      '/api/auth/me/locale?lang=en',
    ]);
    expect(fetcher.mock.calls[3]?.[1]?.body).toBe(body);
    expect(
      new Headers(fetcher.mock.calls[3]?.[1]?.headers).get('Authorization'),
    ).toBe('Bearer new-fixture');
  });

  it('preserves Problem Details and stops after the first retry', async () => {
    const { client, fetcher } = testClient();
    fetcher
      .mockResolvedValueOnce(tokens('first-fixture'))
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(tokens('second-fixture'))
      .mockResolvedValueOnce(unauthorized());

    await expect(
      client.request('/api/auth/me', sessionUserResponseSchema),
    ).rejects.toMatchObject({
      status: 401,
      problem: { title: 'Authentication required' },
    });
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it('treats a rejected refresh as signed out and keeps upstream outages visible', async () => {
    const { client, fetcher } = testClient();
    const signal = new AbortController().signal;
    fetcher
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(
        new Response('upstream unavailable', { status: 502 }),
      );

    await expect(client.currentUser(signal)).resolves.toBeNull();
    await expect(client.currentUser(signal)).rejects.toBeInstanceOf(ApiError);
  });

  it('waits for an in-flight renewal before logout and ignores its result', async () => {
    const { client, fetcher } = testClient();
    let release!: (value: Response) => void;
    const response = new Promise<Response>((resolve) => {
      release = resolve;
    });
    fetcher
      .mockReturnValueOnce(response)
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(unauthorized());
    const signal = new AbortController().signal;

    const pending = client.currentUser(signal);
    const logout = client.logout();
    release(tokens('stale-fixture'));

    await expect(pending).resolves.toBeNull();
    await expect(logout).resolves.toBeUndefined();
    await expect(client.currentUser(signal)).resolves.toBeNull();
    expect(fetcher.mock.calls.map(([path]) => path)).toEqual([
      '/api/auth/refresh?lang=en',
      '/api/auth/logout?lang=en',
      '/api/auth/refresh?lang=en',
    ]);
    expect(
      new Headers(fetcher.mock.calls[1]?.[1]?.headers).get('Authorization'),
    ).toBeNull();
  });
});
