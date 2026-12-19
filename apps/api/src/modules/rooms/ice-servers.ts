import { createHmac, randomBytes } from 'node:crypto';
import { Clock } from '../../common/clock.js';
import { Env } from '../../common/env.js';
import type { IceServerDto, VoiceSeatDto } from './room.dto.js';

export const turnCredentialSeconds = 600;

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

export class IceServersProvider {
  constructor(
    private readonly env: Env,
    private readonly clock: Clock,
    private readonly random: RandomHex = randomHex,
  ) {}

  iceConfig(): Pick<VoiceSeatDto, 'iceServers' | 'iceTransportPolicy'> {
    const { VOICE_STUN_URLS, VOICE_TURN_PROVIDER, VOICE_TURN_URLS, VOICE_TURN_SHARED_SECRET } =
      this.env;
    const iceServers: IceServerDto[] = VOICE_STUN_URLS.length ? [{ urls: VOICE_STUN_URLS }] : [];
    if (VOICE_TURN_PROVIDER === 'shared-secret' && VOICE_TURN_SHARED_SECRET) {
      iceServers.push({
        urls: VOICE_TURN_URLS,
        ...turnCredential(VOICE_TURN_SHARED_SECRET, this.clock.now(), this.random),
      });
    }
    return { iceServers, iceTransportPolicy: this.env.VOICE_ICE_POLICY };
  }
}
