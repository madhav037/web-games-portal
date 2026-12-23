import { afterEach, describe, expect, it, vi } from 'vitest';
import { whenLoadedAndIdle } from './after-load';

const browserThatIsNeverIdle = () => {
  const requestIdleCallback = (run: () => void, options?: { timeout?: number }) =>
    options?.timeout === undefined ? 0 : setTimeout(run, options.timeout);
  vi.stubGlobal('window', { requestIdleCallback, addEventListener: vi.fn() });
  vi.stubGlobal('requestIdleCallback', requestIdleCallback);
  vi.stubGlobal('document', { readyState: 'complete' });
};

describe('whenLoadedAndIdle', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('still starts within two seconds on a loaded page whose main thread never goes idle', () => {
    vi.useFakeTimers();
    browserThatIsNeverIdle();
    const start = vi.fn();

    whenLoadedAndIdle(start);
    vi.advanceTimersByTime(2000);

    expect(start).toHaveBeenCalledOnce();
  });
});
