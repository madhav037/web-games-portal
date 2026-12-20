import { Logger } from '@nestjs/common';
import { createHmac, randomBytes } from 'node:crypto';
import { Clock } from '../../common/clock.js';
import { Env } from '../../common/env.js';
import type { IceServerDto, VoiceSeatDto } from './room.dto.js';

export const turnCredentialSeconds = 600;

const turnRequestTimeoutMs = 3_000;

export type RandomHex = () => string;

const randomHex: RandomHex = () => randomBytes(8).toString('hex');

export function turnCredential(
  secret: string,
  now: Date,
  random: RandomHex,
): { username: string; credential: string } {
  const expiry = Math.floor(now.getTime() / 1000) + turnCredentialSeconds;
  const username = `${expiry}:${random()}`;
  return { username, credential: createHmac('sha1', secret).update(username).digest('base64') };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function browserTurnUrls(urls: unknown): string[] {
  const list = Array.isArray(urls) ? (urls as unknown[]) : [urls];
  return list.filter(
    (url): url is string =>
      typeof url === 'string' && /^turns?:/.test(url) && !/^turns?:[^:?]+:53(?:\?|$)/.test(url),
  );
}

export function cloudflareTurnServers(answer: unknown): IceServerDto[] {
  const servers: unknown[] =
    isRecord(answer) && Array.isArray(answer.iceServers) ? answer.iceServers : [];
  return servers.flatMap((server) => {
    if (!isRecord(server)) return [];
    const { username, credential } = server;
    const urls = browserTurnUrls(server.urls);
    if (typeof username !== 'string' || typeof credential !== 'string' || !urls.length) return [];
    return [{ urls, username, credential }];
  });
}

export class IceServersProvider {
  private readonly logger = new Logger('Voice');

  constructor(
    private readonly env: Env,
    private readonly clock: Clock,
    private readonly random: RandomHex = randomHex,
    private readonly timeoutMs = turnRequestTimeoutMs,
  ) {}

  async iceConfig(): Promise<Pick<VoiceSeatDto, 'iceServers' | 'iceTransportPolicy'>> {
    const { VOICE_STUN_URLS, VOICE_TURN_PROVIDER, VOICE_TURN_URLS, VOICE_TURN_SHARED_SECRET } =
      this.env;
    const iceServers: IceServerDto[] = VOICE_STUN_URLS.length ? [{ urls: VOICE_STUN_URLS }] : [];
    if (VOICE_TURN_PROVIDER === 'shared-secret' && VOICE_TURN_SHARED_SECRET) {
      iceServers.push({
        urls: VOICE_TURN_URLS,
        ...turnCredential(VOICE_TURN_SHARED_SECRET, this.clock.now(), this.random),
      });
    }
    if (VOICE_TURN_PROVIDER === 'cloudflare') iceServers.push(...(await this.cloudflareTurn()));
    return { iceServers, iceTransportPolicy: this.env.VOICE_ICE_POLICY };
  }

  private async cloudflareTurn(): Promise<IceServerDto[]> {
    const { VOICE_TURN_API_URL, VOICE_TURN_KEY_ID = '', VOICE_TURN_API_TOKEN } = this.env;
    const path = `/v1/turn/keys/${encodeURIComponent(VOICE_TURN_KEY_ID)}/credentials/generate-ice-servers`;
    let reason: string;
    try {
      const response = await fetch(new URL(path, VOICE_TURN_API_URL), {
        method: 'POST',
        headers: {
          authorization: `Bearer ${VOICE_TURN_API_TOKEN}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ ttl: turnCredentialSeconds }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const servers = response.ok
        ? cloudflareTurnServers(await response.json().catch(() => null))
        : [];
      if (servers.length) return servers;
      reason = response.ok ? 'no-turn-servers' : `status-${response.status}`;
    } catch (error) {
      reason = error instanceof Error ? error.name : 'unknown-error';
    }
    this.logger.warn({ event: 'turn-credentials-failed', provider: 'cloudflare', reason });
    return [];
  }
}
