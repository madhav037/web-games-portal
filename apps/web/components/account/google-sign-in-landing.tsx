'use client';

import { ApiError } from '@wgp/api-contract';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { rememberSignedIn } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { Button } from '../ui/button';
import { Card } from '../ui/card';

const failures: Record<string, string> = {
  'rate-limited': 'Too many tries. Wait a few minutes, then try again.',
  'age-required': 'Tap "Sign in" and answer the year question first, then try again.',
  'email-unverified':
    "Your Google account's email isn't verified yet. Sign in with an email link instead.",
  unavailable: "Google sign-in isn't available right now. Sign in with an email link instead.",
};
const refused = "Google sign-in didn't finish. Close this page and try again.";
const unreachable = "Couldn't reach the site right now, try again.";

export function GoogleSignInLanding() {
  const router = useRouter();
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get('error');
    if (error) return setFailure(failures[error] ?? refused);
    const controller = new AbortController();
    browserApi(controller.signal)
      .getMe()
      .then(({ email }) => {
        rememberSignedIn(deviceStorage(), email);
        router.replace('/');
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setFailure(error instanceof ApiError ? refused : unreachable);
      });
    return () => controller.abort();
  }, [router]);

  return (
    <section aria-labelledby="google-title" className="w-full max-w-115">
      <Card>
        <h1 id="google-title" className="text-display-lg">
          {failure ? "Couldn't sign you in" : 'Signing you in'}
        </h1>
        {failure ? (
          <>
            <p role="alert">{failure}</p>
            <Button variant="sun" href="/">
              Back to playing
            </Button>
          </>
        ) : (
          <p role="status">One moment…</p>
        )}
      </Card>
    </section>
  );
}
