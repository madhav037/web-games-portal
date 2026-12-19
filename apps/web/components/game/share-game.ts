import type { ChallengeLineKey } from '@wgp/api-contract';
import { browserApi } from '../../lib/browser-api';
import { gamePath } from '../../lib/game-path';
import { siteName } from '../../lib/site';

export type ShareState = 'idle' | 'copied' | 'failed';

const createTimeoutMs = 3000;

type Shared = { title: string; text: string; url: string };

async function challengeOrGameLink(
  title: string,
  slug: string,
  messageKey: ChallengeLineKey,
): Promise<Shared> {
  try {
    const { url, message } = await (
      await browserApi(AbortSignal.timeout(createTimeoutMs))
    ).createChallenge({
      gameSlug: slug,
      messageKey,
    });
    return { title, text: message, url };
  } catch {
    return {
      title,
      text: `Play ${title} with me on ${siteName}`,
      url: new URL(gamePath(slug), window.location.origin).href,
    };
  }
}

export async function shareGame(
  title: string,
  slug: string,
  messageKey: ChallengeLineKey,
): Promise<ShareState> {
  const data = await challengeOrGameLink(title, slug, messageKey);
  if (navigator.share && navigator.canShare?.(data) && matchMedia('(pointer: coarse)').matches) {
    await navigator.share(data).catch(() => undefined);
    return 'idle';
  }
  try {
    await navigator.clipboard.writeText(data.url);
    return 'copied';
  } catch {
    return 'failed';
  }
}
