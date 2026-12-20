'use client';

import type { ReactNode } from 'react';
import { rememberAfterSignIn } from '../../lib/after-sign-in';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { Button } from '../ui/button';

export function FriendsSignIn({ returnTo, children }: { returnTo: string; children?: ReactNode }) {
  const signInSheet = useSignInSheet();
  return (
    <div className="flex flex-wrap justify-center gap-2.5">
      <Button
        variant="ink"
        onClick={() => {
          rememberAfterSignIn({ returnTo });
          signInSheet.open('friends');
        }}
      >
        Sign in
      </Button>
      {children}
      {signInSheet.sheet}
    </div>
  );
}
