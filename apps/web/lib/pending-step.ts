const pendingLifetimeMs = 60 * 60 * 1000;

export function rememberPending(
  storage: Storage | undefined,
  key: string,
  step: Record<string, string>,
  now = Date.now(),
): void {
  try {
    storage?.setItem(key, JSON.stringify({ step, at: now }));
  } catch (error) {
    console.warn('This browser would not keep the pending step', error);
  }
}

export function takePending(
  storage: Storage | undefined,
  key: string,
  now = Date.now(),
): Partial<Record<string, unknown>> | undefined {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return undefined;
    storage?.removeItem(key);
    const { step, at } = JSON.parse(raw) as { step?: unknown; at?: unknown };
    const fresh = typeof at === 'number' && now - at < pendingLifetimeMs;
    return fresh && typeof step === 'object' && step !== null ? step : undefined;
  } catch {
    return undefined;
  }
}
