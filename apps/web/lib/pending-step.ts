const pendingLifetimeMs = 60 * 60 * 1000;

export function rememberPending(
  storage: Storage | undefined,
  key: string,
  fields: Record<string, string>,
  now = Date.now(),
): void {
  try {
    storage?.setItem(key, JSON.stringify({ ...fields, at: now }));
  } catch (error) {
    console.warn('This browser would not keep the step to finish after sign-in', key, error);
  }
}

export function takePending(
  storage: Storage | undefined,
  key: string,
  now = Date.now(),
): Record<string, unknown> | undefined {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return undefined;
    storage?.removeItem(key);
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return undefined;
    const { at, ...fields } = value as Record<string, unknown>;
    return typeof at === 'number' && now - at < pendingLifetimeMs ? fields : undefined;
  } catch {
    return undefined;
  }
}
