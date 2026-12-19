import type { ChallengeLineKey } from '@wgp/api-contract';
import { browserApi } from '../../lib/browser-api';
import { gamePath } from '../../lib/game-path';
import { type Shared, type ShareState, shareOrCopy } from '../../lib/share-link';
import { siteName } from '../../lib/site';

const createTimeoutMs = 3000;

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
  return shareOrCopy(await challengeOrGameLink(title, slug, messageKey));
}
