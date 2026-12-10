import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character],
  );

function consentPage(query) {
  const hidden = ['client_id', 'redirect_uri', 'state', 'scope']
    .map(
      (name) => `<input type="hidden" name="${name}" value="${escapeHtml(query.get(name) ?? '')}">`,
    )
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fake Google sign-in</title></head><body>
<h1>Fake Google sign-in</h1>
<form method="post" action="/o/oauth2/v2/auth">${hidden}
<label>Email <input name="email" type="email" required></label>
<label><input name="email_verified" type="checkbox" value="true" checked> Email verified</label>
<button type="submit">Continue</button>
</form>
<form method="post" action="/o/oauth2/v2/auth">${hidden}<input type="hidden" name="deny" value="true"><button type="submit">Cancel</button></form>
</body></html>`;
}

function readBody(request) {
  return new Promise((resolve) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => resolve(body));
  });
}

function json(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}

export function startFakeGoogle(port = 0) {
  const codes = new Map();
  const tokens = new Map();
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://fake-google');
    const body = new URLSearchParams(await readBody(request));
    if (request.method === 'GET' && url.pathname === '/o/oauth2/v2/auth') {
      if (url.searchParams.get('response_type') !== 'code' || !url.searchParams.get('client_id')) {
        return json(response, 400, { error: 'invalid_request' });
      }
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return response.end(consentPage(url.searchParams));
    }
    if (request.method === 'POST' && url.pathname === '/o/oauth2/v2/auth') {
      const back = new URL(body.get('redirect_uri') ?? '');
      const state = body.get('state');
      if (state) back.searchParams.set('state', state);
      if (body.get('deny') === 'true') {
        back.searchParams.set('error', 'access_denied');
      } else {
        const email = (body.get('email') ?? '').trim();
        const code = randomBytes(16).toString('hex');
        codes.set(code, {
          redirectUri: body.get('redirect_uri'),
          clientId: body.get('client_id'),
          user: {
            sub: `fake-${email.toLowerCase()}`,
            email,
            email_verified: body.get('email_verified') === 'true',
          },
        });
        back.searchParams.set('code', code);
      }
      response.writeHead(302, { location: back.href });
      return response.end();
    }
    if (request.method === 'POST' && url.pathname === '/token') {
      const grant = codes.get(body.get('code') ?? '');
      codes.delete(body.get('code') ?? '');
      if (
        !grant ||
        body.get('grant_type') !== 'authorization_code' ||
        body.get('redirect_uri') !== grant.redirectUri ||
        body.get('client_id') !== grant.clientId ||
        !body.get('client_secret')
      ) {
        return json(response, 400, { error: 'invalid_grant' });
      }
      const accessToken = randomBytes(16).toString('hex');
      tokens.set(accessToken, grant.user);
      return json(response, 200, {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: 3599,
        scope: 'openid email',
      });
    }
    if (request.method === 'GET' && url.pathname === '/v1/userinfo') {
      const token =
        request.headers.authorization?.replace(/^Bearer /, '') ??
        url.searchParams.get('access_token');
      const user = tokens.get(token ?? '');
      if (!user) return json(response, 401, { error: 'invalid_token' });
      return json(response, 200, user);
    }
    response.writeHead(404).end();
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const { port: bound } = server.address();
      const url = `http://127.0.0.1:${bound}`;
      resolve({
        url,
        env: {
          GOOGLE_AUTHORIZATION_URL: `${url}/o/oauth2/v2/auth`,
          GOOGLE_TOKEN_URL: `${url}/token`,
          GOOGLE_USERINFO_URL: `${url}/v1/userinfo`,
        },
        stop: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const fake = await startFakeGoogle(Number(process.argv[2] ?? 3004));
  console.log('Fake Google on %s', fake.url);
}
