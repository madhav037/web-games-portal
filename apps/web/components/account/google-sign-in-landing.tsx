'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { browserApi } from '../../lib/browser-api';
import { pathAfterSignIn } from '../../lib/after-sign-in';
import { finishSignIn } from '../../lib/finish-sign-in';
import { Button } from '../ui/button';
import { Card } from '../ui/card';

const failures: Record<string, string> = {
  'rate-limited': 'Too many tries. Wait a few minutes, then try again.',
  'age-required':
    'That Google account is new here. Tap "Log in" and answer the year question to create your account.',
  'email-unverified':
    "Your Google account's email isn't verified yet. Log in with an email link instead.",
  unavailable: "Google login isn't available right now. Log in with an email link instead.",
};
const refused = "Google login didn't finish. Close this page and try again.";
const unreachable = "Couldn't reach the site right now, try again.";

export function GoogleSignInLanding() {
  const router = useRouter();
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get('error');
    if (error) return setFailure(failures[error] ?? refused);
    const controller = new AbortController();
    browserApi(controller.signal)
      .then(finishSignIn)
      .then(() => pathAfterSignIn())
      .then((path) => router.replace(path))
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
          {failure ? "Couldn't log you in" : 'Logging you in'}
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
