import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type RetryChain, type RetryPage, retryDelayMs, startAutoRetry } from './auto-retry';

describe('retryDelayMs', () => {
  it.each([
    [1, 5_000],
    [2, 10_000],
    [3, 20_000],
    [4, 40_000],
    [5, 60_000],
    [9, 60_000],
  ])('waits longer after each failed attempt: attempt %i waits %i ms', (attempt, delay) => {
    expect(retryDelayMs(attempt, 0.5)).toBe(delay);
  });

  it('spreads the wait by a fifth either way', () => {
    expect(retryDelayMs(1, 0)).toBe(4_000);
    expect(retryDelayMs(1, 1)).toBe(6_000);
  });
});

describe('startAutoRetry', () => {
  let page: RetryPage & { show(): void; hide(): void; goOnline(): void };
  let chain: RetryChain;
  const retry = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    retry.mockReset();
    chain = { attempts: 0, lastAttemptAt: Number.NEGATIVE_INFINITY };
    const window = new EventTarget();
    const document = new EventTarget();
    let visible = true;
    page = {
      window,
      document,
      visible: () => visible,
      show() {
        visible = true;
        document.dispatchEvent(new Event('visibilitychange'));
      },
      hide() {
        visible = false;
        document.dispatchEvent(new Event('visibilitychange'));
      },
      goOnline: () => window.dispatchEvent(new Event('online')),
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('retries by itself, waiting longer each time', () => {
    startAutoRetry(retry, page, chain);

    vi.advanceTimersByTime(4_999);
    expect(retry).toHaveBeenCalledTimes(0);
    vi.advanceTimersByTime(1);
    expect(retry).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000);
    expect(retry).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(19_999);
    expect(retry).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1);
    expect(retry).toHaveBeenCalledTimes(3);
  });

  it('keeps growing the wait when a failed retry shows the page anew', () => {
    const stop = startAutoRetry(retry, page, chain);
    vi.advanceTimersByTime(5_000);
    stop();

    startAutoRetry(retry, page, chain);
    vi.advanceTimersByTime(9_999);
    expect(retry).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(retry).toHaveBeenCalledTimes(2);
  });

  it('starts the waits over after a quiet spell', () => {
    const stop = startAutoRetry(retry, page, chain);
    vi.advanceTimersByTime(5_000);
    stop();
    vi.advanceTimersByTime(120_001);

    startAutoRetry(retry, page, chain);
    vi.advanceTimersByTime(5_000);
    expect(retry).toHaveBeenCalledTimes(2);
  });

  it('pauses while the tab is hidden and retries as soon as it is shown', () => {
    startAutoRetry(retry, page, chain);

    page.hide();
    vi.advanceTimersByTime(60_000);
    expect(retry).toHaveBeenCalledTimes(0);
    page.show();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('retries at once when the browser comes back online', () => {
    startAutoRetry(retry, page, chain);

    page.goOnline();

    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('stops for good once stopped', () => {
    const stop = startAutoRetry(retry, page, chain);

    stop();
    page.goOnline();
    page.show();
    vi.advanceTimersByTime(600_000);

    expect(retry).toHaveBeenCalledTimes(0);
  });
});
