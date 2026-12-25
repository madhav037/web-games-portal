'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { readAgeAnswer } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { pathAfterSignIn } from '../../lib/after-sign-in';
import { finishSignIn } from '../../lib/finish-sign-in';
import { siteName } from '../../lib/site';
import { Button } from '../ui/button';
import { AgeQuestion, ageQuestion, NoAccountYet } from './age-question';
import { EmailLinkForm, failureMessage } from './email-link-form';
import { FannedArt, type FanGame } from './fanned-art';

type Step = 'ready' | 'age' | 'refused' | 'already' | 'expired' | 'resent';

const titles: Record<Step, string> = {
  ready: `Log in to ${siteName}`,
  age: ageQuestion,
  refused: 'Thanks for telling us',
  already: 'You’re already logged in',
  expired: 'This link has run out',
  resent: 'Check your email',
};

const isSignedIn = () =>
  browserApi()
    .then((api) => api.getMe())
    .then(
      () => true,
      () => false,
    );

const linkToken = () => new URLSearchParams(window.location.search).get('token') ?? '';

export function ConfirmSignIn({ art }: { art: FanGame[] }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('ready');
  const [signingIn, setSigningIn] = useState(false);
  const [failure, setFailure] = useState<string>();
  const linkAccepted = useRef(false);

  useEffect(() => {
    if (!linkToken()) setStep('expired');
  }, []);

  const signIn = async (ageConfirmed = readAgeAnswer(deviceStorage()) === 'adult') => {
    setSigningIn(true);
    setFailure(undefined);
    try {
      const api = await browserApi();
      if (!linkAccepted.current) {
        await api.confirmEmailLink({ token: linkToken(), ageConfirmed: ageConfirmed || undefined });
        linkAccepted.current = true;
      }
      await finishSignIn(api);
      router.replace(await pathAfterSignIn());
    } catch (error) {
      const already =
        error instanceof ApiError && error.code === 'LINK_EXPIRED' && (await isSignedIn());
      setSigningIn(false);
      if (already) return setStep('already');
      if (!(error instanceof ApiError)) return setFailure(failureMessage(error));
      if (error.code === 'LINK_EXPIRED' || error.code === 'VALIDATION_FAILED') {
        return setStep('expired');
      }
      if (error.code === 'AGE_REQUIRED') {
        return setStep(readAgeAnswer(deviceStorage()) === 'refused' ? 'refused' : 'age');
      }
      setFailure(failureMessage(error));
    }
  };

  return (
    <section
      aria-labelledby="confirm-title"
      className="grid items-center gap-6 rounded-xl bg-tomato px-5 py-7 text-on-brand md:grid-cols-[1.1fr_1fr] md:gap-10 md:px-10 md:py-12 [&_.text-soft]:text-on-brand"
    >
      <div className="grid max-w-120 gap-3.5">
        <h1 id="confirm-title" className="text-display-xl">
          {titles[step]}
        </h1>
        {failure ? (
          <p role="alert" className="rounded-md bg-panel p-3.5 text-sm font-bold text-ink">
            {failure}
          </p>
        ) : null}
        {step === 'ready' ? (
          <>
            <p>Tap the button to finish logging in on this device.</p>
            <Button variant="sun-flat" onClick={() => void signIn()} disabled={signingIn}>
              Log in
            </Button>
            <p className="text-sm">Didn't ask for this? Close the page and nothing happens.</p>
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
              <Button variant="sun-flat" href="/">
                Go to the games
              </Button>
            }
          />
        ) : null}
        {step === 'already' ? (
          <>
            <p>This link has done its job. You don't need a new one.</p>
            <Button variant="sun-flat" href="/">
              Go to the games
            </Button>
          </>
        ) : null}
        {step === 'expired' ? (
          <>
            <p>Login links work once, for 15 minutes. Send yourself a new one.</p>
            <EmailLinkForm submitLabel="Send a new link" onSent={() => setStep('resent')} />
          </>
        ) : null}
        {step === 'resent' ? (
          <p role="status">A new link is on its way. It works once, for 15 minutes.</p>
        ) : null}
      </div>
      <FannedArt games={art} size="lg" />
    </section>
  );
}
