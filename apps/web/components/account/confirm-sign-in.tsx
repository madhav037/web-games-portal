'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { readAgeAnswer } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { pathAfterSignIn } from '../../lib/after-sign-in';
import { finishSignIn } from '../../lib/finish-sign-in';
import { siteName } from '../../lib/site';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { AgeQuestion, ageQuestion, NoAccountYet } from './age-question';
import { EmailLinkForm, failureMessage } from './email-link-form';

type Step = 'ready' | 'age' | 'refused' | 'expired' | 'resent';

const titles: Record<Step, string> = {
  ready: `Sign in to ${siteName}`,
  age: ageQuestion,
  refused: 'Thanks for telling us',
  expired: 'This link has run out',
  resent: 'Check your email',
};

const linkToken = () => new URLSearchParams(window.location.search).get('token') ?? '';

export function ConfirmSignIn() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('ready');
  const [signingIn, setSigningIn] = useState(false);
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    if (!linkToken()) setStep('expired');
  }, []);

  const signIn = async (ageConfirmed = readAgeAnswer(deviceStorage()) === 'adult') => {
    setSigningIn(true);
    setFailure(undefined);
    try {
      const api = await browserApi();
      await api.confirmEmailLink({ token: linkToken(), ageConfirmed: ageConfirmed || undefined });
      await finishSignIn(api);
      router.replace(await pathAfterSignIn());
    } catch (error) {
      setSigningIn(false);
      if (!(error instanceof ApiError)) return setFailure(failureMessage(error));
      if (error.code === 'LINK_EXPIRED') return setStep('expired');
      if (error.code === 'AGE_REQUIRED') {
        return setStep(readAgeAnswer(deviceStorage()) === 'refused' ? 'refused' : 'age');
      }
      setFailure(failureMessage(error));
    }
  };

  return (
    <section aria-labelledby="confirm-title" className="w-full max-w-115">
      <Card>
        <h1 id="confirm-title" className="text-display-lg">
          {titles[step]}
        </h1>
        {failure ? (
          <p role="alert" className="text-sm font-bold">
            {failure}
          </p>
        ) : null}
        {step === 'ready' ? (
          <>
            <p>Tap the button to finish signing in on this device.</p>
            <Button variant="sun" onClick={() => void signIn()} disabled={signingIn}>
              Sign in
            </Button>
            <p className="text-sm text-soft">
              Didn't ask for this? Close the page and nothing happens.
            </p>
          </>
        ) : null}
        {step === 'age' ? (
          <AgeQuestion
            onAnswer={(answer) => (answer === 'adult' ? void signIn(true) : setStep('refused'))}
          />
        ) : null}
        {step === 'refused' ? (
          <NoAccountYet
            action={
              <Button variant="sun" href="/">
                Go to the games
              </Button>
            }
          />
        ) : null}
        {step === 'expired' ? (
          <>
            <p>Sign-in links work once, for 15 minutes. Send yourself a new one.</p>
            <EmailLinkForm submitLabel="Send a new link" onSent={() => setStep('resent')} />
          </>
        ) : null}
        {step === 'resent' ? (
          <p role="status">A new link is on its way. It works once, for 15 minutes.</p>
        ) : null}
      </Card>
    </section>
  );
}
