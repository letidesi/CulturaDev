import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import process from 'node:process';
import { setTimeout } from 'node:timers/promises';
import { URL } from 'node:url';

const webOrigin = 'http://127.0.0.1:4310';
const refreshTokens = new Map();
const accessTokens = new Map();

function json(response, status, payload, type = 'application/json') {
  response.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(payload));
}

function problem(response, status) {
  json(
    response,
    status,
    { title: 'Fixture error', status },
    'application/problem+json',
  );
}

function cookie(name, value, path) {
  return name + '=' + value + '; Path=' + path + '; HttpOnly; SameSite=Lax';
}

function readCookie(request, name) {
  const field = (request.headers.cookie ?? '')
    .split(/;\s*/)
    .find((item) => item.startsWith(name + '='));
  return field?.slice(name.length + 1);
}

function issueRefresh(session) {
  const value = randomUUID();
  refreshTokens.set(value, session);
  session.refresh = value;
  return cookie('fixture_refresh', value, '/api/auth');
}

async function handle(request, response) {
  const url = new URL(request.url, webOrigin);
  const route = url.pathname;
  if (route === '/api/health')
    return json(response, 200, { data: { status: 'ok' } });
  if (route === '/__test/expire') {
    accessTokens.clear();
    return json(response, 200, { ok: true });
  }
  if (route === '/api/auth/oidc/start') {
    const flow = randomUUID();
    response.writeHead(302, {
      Location: '/api/auth/oidc/callback?code=' + flow,
      'Set-Cookie': cookie('fixture_flow', flow, '/api/auth/oidc/callback'),
    });
    response.end();
    return;
  }
  if (route === '/api/auth/oidc/callback') {
    const flow = readCookie(request, 'fixture_flow');
    if (!flow || flow !== url.searchParams.get('code'))
      return problem(response, 400);

    const session = {
      id: randomUUID(),
      role: 'member',
      locale: null,
      refresh: '',
      revoked: false,
    };
    response.writeHead(303, {
      Location: '/auth/callback',
      'Set-Cookie': [
        cookie('fixture_flow', '', '/api/auth/oidc/callback') + '; Max-Age=0',
        issueRefresh(session),
      ],
    });
    response.end();
    return;
  }

  if (request.headers['accept-language'] !== url.searchParams.get('lang')) {
    return problem(response, 400);
  }
  if (route === '/api/auth/refresh' || route === '/api/auth/logout') {
    if (request.method !== 'POST' || request.headers.origin !== webOrigin)
      return problem(response, 403);
    const presented = readCookie(request, 'fixture_refresh');
    const session = refreshTokens.get(presented);
    if (route === '/api/auth/logout') {
      if (session) session.revoked = true;
      response.writeHead(204, {
        'Set-Cookie':
          cookie('fixture_refresh', '', '/api/auth') + '; Max-Age=0',
      });
      response.end();
      return;
    }
    await setTimeout(130);
    if (!session || session.revoked) return problem(response, 401);
    if (session.refresh !== presented) {
      session.revoked = true;
      return problem(response, 401);
    }
    const token = randomUUID();
    accessTokens.set(token, session);
    response.setHeader('Set-Cookie', issueRefresh(session));
    return json(response, 200, {
      data: { accessToken: token, tokenType: 'Bearer', expiresIn: 300 },
    });
  }

  const token = request.headers.authorization?.split(' ')[1];
  const session = accessTokens.get(token);
  if (!session || session.revoked) return problem(response, 401);
  if (route === '/api/research') {
    return json(response, 200, {
      data: [],
      pagination: { page: 1, pageSize: 10, total: 0 },
    });
  }
  if (route === '/api/auth/me/locale' && request.method === 'PATCH') {
    let body = '';
    for await (const chunk of request) body += chunk;
    session.locale = JSON.parse(body).locale;
  } else if (route !== '/api/auth/me') {
    return problem(response, 404);
  }
  const { id, role, locale } = session;
  return json(response, 200, { data: { id, role, locale } });
}

const server = createServer((request, response) => {
  void handle(request, response).catch(() => problem(response, 500));
});
server.listen(4311, '127.0.0.1');
process.on('SIGTERM', () => server.close());
