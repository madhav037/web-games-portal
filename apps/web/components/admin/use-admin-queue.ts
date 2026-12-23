'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAdminRefusal } from './admin-shell';

type Fetched<T> = { data: T[]; meta: { nextCursor: string | null } };

export type AdminQueue<T> = { items: T[]; nextCursor: string | null };

export function useAdminQueue<T>(
  fetchPage: (cursor: string | undefined, signal?: AbortSignal) => Promise<Fetched<T>>,
) {
  const refused = useAdminRefusal();
  const [queue, setQueue] = useState<AdminQueue<T> | 'loading' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState('');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const controller = new AbortController();
    setQueue('loading');
    fetchPage(undefined, controller.signal)
      .then(({ data, meta }) => {
        setNow(new Date());
        setQueue({ items: data, nextCursor: meta.nextCursor });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted && !refused(error)) setQueue('failed');
      });
    return () => controller.abort();
  }, [attempt, refused, fetchPage]);

  const loadMore = useCallback(
    async (current: AdminQueue<T>) => {
      if (!current.nextCursor) return;
      setFailure('');
      try {
        const cursor = current.nextCursor;
        const { data, meta } = await fetchPage(cursor);
        setQueue((held) =>
          typeof held === 'object' && held.nextCursor === cursor
            ? { items: [...held.items, ...data], nextCursor: meta.nextCursor }
            : held,
        );
      } catch (error) {
        if (!refused(error)) setFailure('Couldn’t load more, try again.');
      }
    },
    [fetchPage, refused],
  );

  return {
    queue,
    setQueue,
    now,
    failure,
    setFailure,
    loadMore,
    retry: () => setAttempt((held) => held + 1),
    refused,
  };
}
