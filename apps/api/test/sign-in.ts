import type { FakeResend } from '../../../infra/ci/fake-resend.mjs';
import { webOrigin } from './start-api.js';

export async function signInByEmail(
  call: (method: string, path: string, cookie?: string, body?: unknown) => Promise<Response>,
  resend: FakeResend,
  email: string,
): Promise<string> {
  const requested = await call('POST', '/v1/auth/email-link', undefined, {
    email,
    ageConfirmed: true,
  });
  if (requested.status !== 202) throw new Error(`email-link answered ${requested.status}`);
  const link = resend.emails
    .filter((mail) => mail.to.includes(email))
    .at(-1)
    ?.text.match(/https?:\S+/)?.[0];
  const token = new URL(link ?? webOrigin).searchParams.get('token');
  const confirmed = await call('POST', '/v1/auth/email-link/confirm', undefined, { token });
  if (confirmed.status !== 204) throw new Error(`confirm answered ${confirmed.status}`);
  return confirmed.headers.getSetCookie()[0]?.split(';')[0] ?? '';
}
