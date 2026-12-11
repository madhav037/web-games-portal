'use client';

import { useState } from 'react';
import { useOnDemand } from '../../lib/use-on-demand';
import type { SignInReason } from './sign-in-sheet';

export function useSignInSheet() {
  const {
    Loaded: Sheet,
    open: load,
    close,
  } = useOnDemand(
    () => import('./sign-in-sheet').then(({ SignInSheet }) => SignInSheet),
    'sign-in sheet',
  );
  const [reason, setReason] = useState<SignInReason>();

  const open = (why?: SignInReason) => {
    setReason(why);
    load();
  };

  const sheet = Sheet ? <Sheet reason={reason} onClose={close} /> : null;
  return { open, sheet };
}
