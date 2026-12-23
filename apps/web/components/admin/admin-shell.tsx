'use client';

import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, use, useCallback, useEffect, useState } from 'react';
import { forgetSignedIn } from '../../lib/account';
import { adminApi, adminGate } from '../../lib/admin';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { notFoundTitle, siteName } from '../../lib/site';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { AdminSkeleton, Retry } from './admin-states';
import { TwoFactorCard } from './two-factor-card';

type ShellState =
  'loading' | 'verified' | 'setup-required' | 'required' | 'not-found' | 'unavailable' | 'failed';

const RecheckContext = createContext<(error: unknown) => boolean>(() => false);

export function useAdminRefusal(): (error: unknown) => boolean {
  return use(RecheckContext);
}

export function AdminShell({
  children,
  notFoundPage,
}: {
  children: ReactNode;
  notFoundPage: ReactNode;
}) {
  const router = useRouter();
  const [state, setState] = useState<ShellState>('loading');

  const load = useCallback((signal?: AbortSignal) => {
    setState('loading');
    adminApi(signal)
      .getAdminMe()
      .then(({ secondFactor }) => setState(secondFactor))
      .catch((error: unknown) => {
        if (!signal?.aborted) setState(adminGate(error) ?? 'failed');
      });
  }, []);

  const recheck = useCallback(() => load(), [load]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (state === 'not-found') document.title = notFoundTitle;
  }, [state]);

  const refused = useCallback((error: unknown) => {
    const gate = adminGate(error);
    if (gate) setState(gate);
    return gate !== undefined;
  }, []);

  const signOut = async () => {
    await browserApi()
      .then((api) => api.signOut())
      .catch(() => undefined);
    forgetSignedIn(deviceStorage());
    router.replace('/');
  };

  if (state === 'not-found') return notFoundPage;
  const verified = state === 'verified';

  return (
    <div className="page-container pb-8">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b-line border-ink py-3">
        <span className="font-display text-display-md font-bold lowercase">{siteName}</span>
        <span className="rounded-full bg-bar px-2.5 py-0.5 text-xs font-extrabold text-white uppercase">
          Admin
        </span>
        {verified ? (
          <nav aria-label="Admin" className="order-last w-full md:order-none md:w-auto">
            <Button variant="text" href="/admin/reports">
              Reports
            </Button>
            <Button variant="text" href="/admin/chat-reports">
              Chat reports
            </Button>
            <Button variant="text" href="/admin/games">
              Games
            </Button>
            <Button variant="text" href="/admin/analytics">
              Analytics
            </Button>
          </nav>
        ) : null}
        <div className="ml-auto">
          <Button variant="text" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </header>
      <RecheckContext value={refused}>
        <div className="pt-5">
          {verified ? (
            children
          ) : (
            <Gate state={state} onRetry={recheck} onDone={() => setState('verified')} />
          )}
        </div>
      </RecheckContext>
    </div>
  );
}

function Gate({
  state,
  onRetry,
  onDone,
}: {
  state: Exclude<ShellState, 'verified' | 'not-found'>;
  onRetry: () => void;
  onDone: () => void;
}) {
  if (state === 'setup-required' || state === 'required') {
    return (
      <main>
        <TwoFactorCard setUp={state === 'setup-required'} onDone={onDone} onRecheck={onRetry} />
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-140">
      {state === 'loading' ? (
        <AdminSkeleton />
      ) : state === 'unavailable' ? (
        <Card>
          <h1 className="text-display-md">The admin panel isn't set up on this server yet</h1>
          <p className="text-soft">
            Two-factor sign-in needs a server key that hasn't been added. The panel stays closed
            until it is.
          </p>
        </Card>
      ) : (
        <Retry onRetry={onRetry} />
      )}
    </main>
  );
}
