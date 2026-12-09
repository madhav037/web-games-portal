export type RetryPage = { window: EventTarget; document: EventTarget; visible: () => boolean };
export type RetryChain = { attempts: number; lastAttemptAt: number };

const firstDelayMs = 5_000;
const maxDelayMs = 60_000;
const jitter = 0.2;
const quietSpellMs = 2 * maxDelayMs;

const sharedChain: RetryChain = { attempts: 0, lastAttemptAt: Number.NEGATIVE_INFINITY };

export function retryDelayMs(attempt: number, random = Math.random()): number {
  const delay = Math.min(firstDelayMs * 2 ** (attempt - 1), maxDelayMs);
  return Math.round(delay * (1 - jitter + random * 2 * jitter));
}

export function startAutoRetry(
  retry: () => void,
  page: RetryPage,
  chain: RetryChain = sharedChain,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const attempt = () => {
    chain.attempts += 1;
    chain.lastAttemptAt = Date.now();
    retry();
    schedule();
  };

  function schedule() {
    clearTimeout(timer);
    if (!page.visible()) return;
    if (Date.now() - chain.lastAttemptAt > quietSpellMs) chain.attempts = 0;
    timer = setTimeout(attempt, retryDelayMs(chain.attempts + 1));
  }

  const onVisibilityChange = () => (page.visible() ? attempt() : clearTimeout(timer));

  schedule();
  page.window.addEventListener('online', attempt);
  page.document.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    clearTimeout(timer);
    page.window.removeEventListener('online', attempt);
    page.document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
