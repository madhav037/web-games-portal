const longestIdleWaitMs = 2000;

export function whenLoadedAndIdle(start: () => void): void {
  const startWhenIdle = () =>
    'requestIdleCallback' in window
      ? requestIdleCallback(start, { timeout: longestIdleWaitMs })
      : setTimeout(start);
  if (document.readyState === 'complete') startWhenIdle();
  else window.addEventListener('load', startWhenIdle, { once: true });
}
