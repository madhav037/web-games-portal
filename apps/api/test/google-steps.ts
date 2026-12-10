export const sessionCookie = /^__Host-session=([A-Za-z0-9_-]{43}); /;
export const stateCookie = /^__Host-oauth-state=([^;]*); /;

export const pairOf = (response: Response, pattern: RegExp) =>
  response.headers
    .getSetCookie()
    .find((value) => pattern.test(value))
    ?.split(';')[0];

export interface GoogleSteps {
  start(query?: string): Promise<{ response: Response; cookie: string }>;
  approve(authorizeUrl: string, email: string, verified?: boolean): Promise<URL>;
  callback(search: string, cookie: string, ip?: string): Promise<Response>;
  signIn(email: string, options?: { query?: string; verified?: boolean }): Promise<Response>;
}

export function googleSteps(apiUrl: string, googleUrl: string, freshIp: () => string): GoogleSteps {
  const start = async (query = '?ageConfirmed=true') => {
    const response = await fetch(`${apiUrl}/v1/auth/google${query}`, { redirect: 'manual' });
    return { response, cookie: pairOf(response, stateCookie) ?? '' };
  };

  const approve = async (authorizeUrl: string, email: string, verified = true) => {
    const asked = new URL(authorizeUrl).searchParams;
    const form = new URLSearchParams({
      client_id: asked.get('client_id') ?? '',
      redirect_uri: asked.get('redirect_uri') ?? '',
      state: asked.get('state') ?? '',
      email,
    });
    if (verified) form.set('email_verified', 'true');
    const response = await fetch(`${googleUrl}/o/oauth2/v2/auth`, {
      method: 'POST',
      body: form,
      redirect: 'manual',
    });
    return new URL(response.headers.get('location') ?? '');
  };

  const callback = (search: string, cookie: string, ip = freshIp()) =>
    fetch(`${apiUrl}/v1/auth/google/callback${search}`, {
      redirect: 'manual',
      headers: { cookie, 'x-forwarded-for': ip },
    });

  const signIn = async (
    email: string,
    { query = '?ageConfirmed=true', verified = true }: { query?: string; verified?: boolean } = {},
  ) => {
    const { response, cookie } = await start(query);
    const back = await approve(response.headers.get('location') ?? '', email, verified);
    return callback(back.search, cookie);
  };

  return { start, approve, callback, signIn };
}
