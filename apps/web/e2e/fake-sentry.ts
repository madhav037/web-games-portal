import { expect } from '@playwright/test';

export const fakeSentryUrl = process.env.FAKE_SENTRY_URL ?? 'http://127.0.0.1:3003';

export const playerSecrets = {
  cookie: 'player-session-cookie-secret',
  token: 'sign-in-token-secret',
  email: 'player@example.com',
};

type SentryEvent = {
  release?: string;
  user?: unknown;
  tags?: Record<string, string>;
  exception?: { values?: { value?: string }[] };
};

type Envelope = { items: { header: { type: string }; payload: SentryEvent }[] };

async function envelopes(): Promise<Envelope[]> {
  const response = await fetch(`${fakeSentryUrl}/envelopes`);
  return (await response.json()) as Envelope[];
}

export async function reportedEvents(
  matches: (event: SentryEvent) => boolean,
): Promise<{ events: SentryEvent[]; envelopes: Envelope[] }> {
  let found: Envelope[] = [];
  await expect
    .poll(async () => {
      found = (await envelopes()).filter((envelope) =>
        envelope.items.some((item) => item.header.type === 'event' && matches(item.payload)),
      );
      return found.length;
    })
    .toBeGreaterThan(0);
  const events = found.flatMap((envelope) =>
    envelope.items.filter((item) => item.header.type === 'event').map((item) => item.payload),
  );
  return { events, envelopes: found };
}

export function expectNoPersonalData(reported: unknown): void {
  const text = JSON.stringify(reported);
  for (const secret of Object.values(playerSecrets)) expect(text).not.toContain(secret);
  expect(text).not.toMatch(/"user"|ip_address|x-forwarded-for|cookie"|authorization/i);
  expect(text).not.toMatch(/[?&](token|email)=/);
}
