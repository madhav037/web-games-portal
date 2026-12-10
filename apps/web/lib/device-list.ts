export type DeviceList<T> = {
  key: string;
  read: (storage: Storage | undefined) => T[];
  write: (storage: Storage | undefined, items: T[]) => void;
  clear: (storage: Storage | undefined) => void;
  subscribe: (listener: () => void) => () => void;
  snapshot: () => T[];
};

export function deviceStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function deviceList<T>({
  key,
  isItem,
}: {
  key: string;
  isItem: (value: unknown) => value is T;
}): DeviceList<T> {
  const listeners = new Set<() => void>();
  let cachedRaw: string | null | undefined;
  let cachedItems: T[] = [];

  const stored = (storage: Storage | undefined): string | null => {
    try {
      return storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };

  const parse = (raw: string | null): T[] => {
    try {
      const value: unknown = JSON.parse(raw ?? '[]');
      return Array.isArray(value) ? value.filter(isItem) : [];
    } catch {
      return [];
    }
  };

  const write = (storage: Storage | undefined, items: T[]): void => {
    try {
      if (items.length === 0) storage?.removeItem(key);
      else storage?.setItem(key, JSON.stringify(items));
    } catch (error) {
      console.warn('This browser would not keep a device list', key, error);
    }
    listeners.forEach((listener) => listener());
  };

  return {
    key,
    read: (storage) => parse(stored(storage)),
    write,
    clear: (storage) => write(storage, []),
    subscribe: (listener) => {
      const onStorage = (event: StorageEvent) => {
        if (event.key === key || event.key === null) listener();
      };
      listeners.add(listener);
      window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', onStorage);
      };
    },
    snapshot: () => {
      const raw = stored(deviceStorage());
      if (raw !== cachedRaw) {
        cachedRaw = raw;
        cachedItems = parse(raw);
      }
      return cachedItems;
    },
  };
}

export function htmlFlag(name: string, key: string) {
  return {
    set: (present: boolean): void => {
      document.documentElement.toggleAttribute(`data-${name}`, present);
    },
    script: `try{if(JSON.parse(localStorage.getItem(${JSON.stringify(key)})||"[]").length)document.documentElement.setAttribute(${JSON.stringify(`data-${name}`)},"")}catch(e){}`,
  };
}
