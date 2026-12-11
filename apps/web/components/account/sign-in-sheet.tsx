'use client';

import { useState } from 'react';
import { readAgeAnswer } from '../../lib/account';
import { deviceStorage } from '../../lib/device-list';
import { privacyPath, termsPage } from '../../lib/legal';
import { siteName } from '../../lib/site';
import { TextLink } from '../legal/text-link';
import { Button, buttonClassName } from '../ui/button';
import { closeSheet, Sheet } from '../ui/sheet';
import { AgeQuestion, ageQuestion, NoAccountYet } from './age-question';
import { EmailLinkForm } from './email-link-form';

export type SignInReason = 'heart';

type Step =
  { name: 'age' } | { name: 'refused' } | { name: 'email' } | { name: 'sent'; email: string };

function firstStep(): Step {
  const answer = readAgeAnswer(deviceStorage());
  if (answer === 'refused') return { name: 'refused' };
  return answer === 'adult' ? { name: 'email' } : { name: 'age' };
}

const titles = {
  age: ageQuestion,
  refused: 'Thanks for telling us',
  email: `Sign in to ${siteName}`,
  sent: 'Check your email',
};

const heartTitle = 'Save it to your Favorites';

export function SignInSheet({ reason, onClose }: { reason?: SignInReason; onClose: () => void }) {
  const [step, setStep] = useState<Step>(firstStep);
  const fromHeart = reason === 'heart' && step.name === 'email';

  return (
    <Sheet
      titleId="sign-in-title"
      title={fromHeart ? heartTitle : titles[step.name]}
      onClose={onClose}
    >
      <div className="mt-2 grid gap-3.5">
        {step.name === 'age' ? (
          <AgeQuestion
            onAnswer={(answer) =>
              setStep(answer === 'adult' ? { name: 'email' } : { name: 'refused' })
            }
          />
        ) : null}
        {step.name === 'refused' ? (
          <NoAccountYet
            action={
              <Button variant="sun" onClick={closeSheet}>
                Keep playing
              </Button>
            }
          />
        ) : null}
        {step.name === 'email' ? (
          <>
            <p className="text-soft">
              {fromHeart
                ? "Favorites need an account, so they follow you to any device. It's free, with no password."
                : 'Keep Favorites and Recently played on every device.'}
            </p>
            <a
              href="/v1/auth/google?ageConfirmed=true"
              className={buttonClassName({ variant: 'outline' })}
            >
              <img src="/google-g.svg" alt="" width={20} height={20} />
              Continue with Google
            </a>
            <p className="flex items-center gap-3 text-sm font-extrabold text-soft before:h-0.5 before:flex-1 before:bg-skeleton after:h-0.5 after:flex-1 after:bg-skeleton">
              or
            </p>
            <EmailLinkForm
              submitLabel="Email me a sign-in link"
              onSent={(email) => setStep({ name: 'sent', email })}
            />
            <p className="text-sm font-bold text-soft">
              By signing in you agree to our{' '}
              <TextLink href={termsPage.path} newTab>
                Terms
              </TextLink>{' '}
              and{' '}
              <TextLink href={privacyPath} newTab>
                Privacy policy
              </TextLink>
              .
            </p>
          </>
        ) : null}
        {step.name === 'sent' ? (
          <>
            <p role="status">
              We sent a sign-in link to <b className="break-all">{step.email}</b>. It works once,
              for 15 minutes, on any device.
            </p>
            <p className="text-sm text-soft">
              Nothing there? Check spam, or{' '}
              <button
                type="button"
                className="min-h-11 font-bold text-ink underline"
                onClick={() => setStep({ name: 'email' })}
              >
                use a different email
              </button>
              .
            </p>
            <Button variant="outline" onClick={closeSheet}>
              Back to playing
            </Button>
          </>
        ) : null}
      </div>
    </Sheet>
  );
}
