'use client';

import { useState } from 'react';
import type { SignInReason, SignInSheet } from './sign-in-sheet';

export function useSignInSheet() {
  const [Sheet, setSheet] = useState<typeof SignInSheet>();
  const [reason, setReason] = useState<SignInReason>();

  const open = (why?: SignInReason) => {
    setReason(why);
    import('./sign-in-sheet')
      .then(({ SignInSheet: Loaded }) => setSheet(() => Loaded))
      .catch((error: unknown) => console.warn('The sign-in sheet did not load', error));
  };

  const sheet = Sheet ? <Sheet reason={reason} onClose={() => setSheet(undefined)} /> : null;
  return { open, sheet };
}
