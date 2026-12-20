'use client';

import { useEffect, useState } from 'react';
import { readAgeAnswer } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { privacyPath, termsPage } from '../../lib/legal';
import { picksOrNewest } from '../../lib/picks';
import { TextLink } from '../legal/text-link';
import { Button, buttonClassName } from '../ui/button';
import { closeSheet, Sheet } from '../ui/sheet';
import { AgeQuestion, ageQuestion, NoAccountYet } from './age-question';
import { EmailLinkForm } from './email-link-form';
import { FannedArt, type FanGame } from './fanned-art';

export type SignInReason = 'heart' | 'room' | 'friends';

type Step =
  { name: 'age' } | { name: 'refused' } | { name: 'email' } | { name: 'sent'; email: string };

function firstStep(): Step {
  const answer = readAgeAnswer(deviceStorage());
  if (answer === 'refused') return { name: 'refused' };
  return answer === 'adult' ? { name: 'email' } : { name: 'age' };
}

const bandTitle = 'Log in or create your account';

const titles = {
  age: ageQuestion,
  refused: 'Thanks for telling us',
  email: bandTitle,
  sent: bandTitle,
};

const reasons: Record<SignInReason, { title: string; line: string }> = {
  heart: {
    title: 'Save it to your Favorites',
    line: "Favorites need an account, so they follow you to any device. It's free, with no password.",
  },
  room: {
    title: 'Log in to play with friends',
    line: "Rooms and their chat need an account. Friends see your chat name, never your email. It's free, with no password.",
  },
  friends: {
    title: 'Log in to add friends',
    line: "Friends need an account. Friends see your chat name, never your email. It's free, with no password.",
  },
};

export function SignInSheet({ reason, onClose }: { reason?: SignInReason; onClose: () => void }) {
  const [step, setStep] = useState<Step>(firstStep);
  const why = reason && step.name === 'email' ? reasons[reason] : undefined;
  const [art, setArt] = useState<FanGame[]>([]);
  const banded = step.name === 'email' || step.name === 'sent';

  useEffect(() => {
    const controller = new AbortController();
    browserApi(controller.signal)
      .then((api) => picksOrNewest(api, 3))
      .then(setArt, () => undefined);
    return () => controller.abort();
  }, []);

  return (
    <Sheet
      titleId="sign-in-title"
      title={why?.title ?? titles[step.name]}
      band={banded ? <FanSlot games={art} /> : undefined}
      onClose={onClose}
    >
      <div className="mt-2 grid gap-3.5">
        {step.name === 'age' ? (
          <AgeQuestion
            onAnswer={(answer) =>
              setStep(answer === 'adult' ? { name: 'email' } : { name: 'refused' })
            }
            skip={
              <Button variant="outline" onClick={() => setStep({ name: 'email' })}>
                I already have an account
              </Button>
            }
          />
        ) : null}
        {step.name === 'refused' ? (
          <NoAccountYet
            action={
              <Button variant="sun-flat" onClick={closeSheet}>
                Keep playing
              </Button>
            }
          />
        ) : null}
        {step.name === 'email' ? (
          <>
            <p className="text-center text-soft">
              {why?.line ?? 'New or returning, just enter your email. No password needed.'}
            </p>
            <a
              href={
                readAgeAnswer(deviceStorage()) === 'adult'
                  ? '/v1/auth/google?ageConfirmed=true'
                  : '/v1/auth/google'
              }
              className={buttonClassName({ variant: 'outline' })}
            >
              <img src="/google-g.svg" alt="" width={20} height={20} />
              Continue with Google
            </a>
            <p className="flex items-center gap-3 text-sm font-extrabold text-soft before:h-0.5 before:flex-1 before:bg-skeleton after:h-0.5 after:flex-1 after:bg-skeleton">
              or
            </p>
            <EmailLinkForm
              submitLabel="Email me a login link"
              onSent={(email) => setStep({ name: 'sent', email })}
            />
            <p className="text-sm font-bold text-soft">
              By logging in you agree to our{' '}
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
            <h3 className="text-display-md">Check your email</h3>
            <p role="status">
              We sent a login link to <b className="break-all">{step.email}</b>. It works once, for
              15 minutes, on any device.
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

function FanSlot({ games }: { games: FanGame[] }) {
  return (
    <div className="mb-2 min-h-21">
      <FannedArt games={games} />
    </div>
  );
}
