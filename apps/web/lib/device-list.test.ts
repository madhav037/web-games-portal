import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceList, htmlFlag } from './device-list';
import { memoryStorage } from './memory-storage';

type Score = { id: string; stars: number };

const isScore = (value: unknown): value is Score => {
  if (typeof value !== 'object' || value === null) return false;
  const { id, stars } = value as Record<string, unknown>;
  return typeof id === 'string' && typeof stars === 'number';
};

const scores = () => deviceList({ key: 'scores', isItem: isScore });

describe('a list kept on this device', () => {
  it('reads a missing list as empty', () => {
    expect(scores().read(memoryStorage())).toEqual([]);
    expect(scores().read(undefined)).toEqual([]);
  });

  it.each([
    ['not JSON', '{oops'],
    ['not a list', '{"id":"a"}'],
  ])('reads stored data that is %s as empty', (_case, stored) => {
    expect(scores().read(memoryStorage({ scores: stored }))).toEqual([]);
  });

  it('keeps only the stored items that pass validation', () => {
    const stored = JSON.stringify([{ id: 'a', stars: 3 }, { id: 'b' }, 'c']);

    expect(scores().read(memoryStorage({ scores: stored }))).toEqual([{ id: 'a', stars: 3 }]);
  });

  it('writes the list under its own key and reads it back', () => {
    const storage = memoryStorage({ other: 'untouched' });

    scores().write(storage, [{ id: 'a', stars: 3 }]);

    expect(JSON.parse(storage.getItem('scores') ?? '')).toEqual([{ id: 'a', stars: 3 }]);
    expect(scores().read(storage)).toEqual([{ id: 'a', stars: 3 }]);
    expect(storage.getItem('other')).toBe('untouched');
  });

  it('removes the key on clear and when an empty list is written', () => {
    const storage = memoryStorage();
    const list = scores();

    list.write(storage, [{ id: 'a', stars: 3 }]);
    list.clear(storage);
    expect(storage.getItem('scores')).toBeNull();

    list.write(storage, [{ id: 'a', stars: 3 }]);
    list.write(storage, []);
    expect(storage.getItem('scores')).toBeNull();
  });

  it('never throws when the browser refuses or blocks storage', () => {
    const blocked = memoryStorage();
    blocked.getItem = () => {
      throw new DOMException('Access is denied', 'SecurityError');
    };
    blocked.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(scores().read(blocked)).toEqual([]);
    expect(() => scores().write(blocked, [{ id: 'a', stars: 3 }])).not.toThrow();
    expect(() => scores().clear(undefined)).not.toThrow();
  });

  describe('subscribers', () => {
    let page: EventTarget;

    beforeEach(() => {
      page = new EventTarget();
      vi.stubGlobal('window', page);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    const storageEvent = (key: string | null) => Object.assign(new Event('storage'), { key });

    it('hears writes and clears on this page until they unsubscribe', () => {
      const list = scores();
      const listener = vi.fn();
      const unsubscribe = list.subscribe(listener);

      list.write(memoryStorage(), [{ id: 'a', stars: 3 }]);
      list.clear(memoryStorage());
      expect(listener).toHaveBeenCalledTimes(2);

      unsubscribe();
      list.clear(memoryStorage());
      expect(listener).toHaveBeenCalledTimes(2);
    });

    it('hears changes from other tabs to its own key or a full clear, and nothing else', () => {
      const listener = vi.fn();
      const unsubscribe = scores().subscribe(listener);

      page.dispatchEvent(storageEvent('scores'));
      page.dispatchEvent(storageEvent(null));
      page.dispatchEvent(storageEvent('other'));
      expect(listener).toHaveBeenCalledTimes(2);

      unsubscribe();
      page.dispatchEvent(storageEvent('scores'));
      expect(listener).toHaveBeenCalledTimes(2);
    });

    it('does not hear writes to a different list', () => {
      const listener = vi.fn();
      scores().subscribe(listener);

      deviceList({ key: 'other', isItem: isScore }).write(memoryStorage(), []);

      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe('snapshot', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('returns the same list until the stored value changes', () => {
      const storage = memoryStorage();
      vi.stubGlobal('window', {
        localStorage: storage,
        addEventListener() {},
        removeEventListener() {},
      });
      const list = scores();

      const first = list.snapshot();
      expect(list.snapshot()).toBe(first);

      list.write(storage, [{ id: 'a', stars: 3 }]);
      expect(list.snapshot()).toEqual([{ id: 'a', stars: 3 }]);
      expect(list.snapshot()).not.toBe(first);
    });
  });
});

describe('an html flag for a device list', () => {
  afterEach(() => vi.unstubAllGlobals());

  const fakeHtml = () => {
    const attributes = new Map<string, string>();
    const documentElement = {
      setAttribute: (name: string, value: string) => void attributes.set(name, value),
      toggleAttribute: (name: string, force: boolean) => {
        if (force) attributes.set(name, '');
        else attributes.delete(name);
        return force;
      },
    };
    return { attributes, document: { documentElement } };
  };

  it('sets and removes a data attribute on <html>', () => {
    const { attributes, document } = fakeHtml();
    vi.stubGlobal('document', document);
    const flag = htmlFlag('scores', 'scores');

    flag.set(true);
    expect(Object.fromEntries(attributes)).toEqual({ 'data-scores': '' });
    flag.set(false);
    expect(attributes.size).toBe(0);
  });

  it('has an inline script that flags a non-empty stored list before paint', () => {
    const { attributes, document } = fakeHtml();
    const run = (stored: string | null) => {
      const localStorage = memoryStorage(stored === null ? {} : { scores: stored });
      new Function('localStorage', 'document', htmlFlag('scores', 'scores').script)(
        localStorage,
        document,
      );
    };

    run('{oops');
    run('[]');
    run(null);
    expect(attributes.size).toBe(0);
    run('[{"id":"a"}]');
    expect(Object.fromEntries(attributes)).toEqual({ 'data-scores': '' });
  });
});
