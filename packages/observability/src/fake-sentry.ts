import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../infra/ci/fake-sentry.mjs', import.meta.url));

export interface SentryEvent {
  release?: string;
  environment?: string;
  tags?: Record<string, unknown>;
  exception?: { values?: { value?: string }[] };
}

interface Envelope {
  items: { header: { type: string }; payload: unknown }[];
}

export interface FakeSentry {
  dsn: string;
  envelopes(): Promise<Envelope[]>;
  events(): Promise<SentryEvent[]>;
  waitForEvent(match: (event: SentryEvent) => boolean): Promise<SentryEvent>;
  stop(): Promise<void>;
}

export async function startFakeSentry(): Promise<FakeSentry> {
  const child = spawn(process.execPath, [script, '0'], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const [line] = (await once(child.stdout, 'data')) as [Buffer];
  const port = /listening on (\d+)/.exec(line.toString())?.[1];
  const baseUrl = `http://127.0.0.1:${port}`;

  async function envelopes(): Promise<Envelope[]> {
    const response = await fetch(`${baseUrl}/envelopes`);
    return (await response.json()) as Envelope[];
  }

  async function events(): Promise<SentryEvent[]> {
    return (await envelopes()).flatMap((envelope) =>
      envelope.items
        .filter((item) => item.header.type === 'event')
        .map((item) => item.payload as SentryEvent),
    );
  }

  return {
    dsn: `http://publickey@127.0.0.1:${port}/1`,
    envelopes,
    events,
    async waitForEvent(match) {
      for (const deadline = Date.now() + 10_000; Date.now() < deadline; await sleep(100)) {
        const found = (await events()).find(match);
        if (found !== undefined) return found;
      }
      throw new Error('No matching Sentry event reached the fake ingest within 10 seconds');
    },
    async stop() {
      child.kill();
      await once(child, 'exit');
    },
  };
}
