'use client';

import type { RatingValue } from '@wgp/api-contract';
import { ApiError } from '@wgp/api-contract/api-error';
import { type ReactNode, useEffect, useState } from 'react';
import { forgetSignedIn } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import {
  guestLineShown,
  guestRatingOf,
  guestRatings,
  markGuestLineShown,
  setGuestRating,
} from '../../lib/guest-ratings';
import { type AccountRead, useAccountAnswer } from '../../lib/use-account-answer';
import { useDeviceList } from '../../lib/use-device-list';
import { useInOrder } from '../../lib/use-in-order';
import { useSignedIn } from '../../lib/use-signed-in';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { Button } from '../ui/button';
import { notSaved, StatusBubble } from '../ui/status-bubble';

interface Props {
  slug: string;
  likeIcon: ReactNode;
  dislikeIcon: ReactNode;
  closeIcon: ReactNode;
}

const readOwn: AccountRead<RatingValue | null> = async (slug, signal) =>
  (await (await browserApi(signal)).getOwnRatings([slug]))[0]?.value ?? null;

export function RatingButtons({ slug, likeIcon, dislikeIcon, closeIcon }: Props) {
  const choices = [
    { value: 1, label: 'Like', icon: likeIcon },
    { value: -1, label: 'Dislike', icon: dislikeIcon },
  ] as const;
  const signedIn = useSignedIn();
  const [own, setOwn] = useAccountAnswer(signedIn, slug, readOwn);
  const [failed, setFailed] = useState(false);
  const [guestLine, setGuestLine] = useState(false);
  const signIn = useSignInSheet();
  const onDevice = useDeviceList(guestRatings);
  const inOrder = useInOrder<RatingValue | null>(slug);
  const current = signedIn ? (own ?? null) : guestRatingOf(onDevice ?? [], slug);

  useEffect(() => {
    if (!failed) return;
    const reset = setTimeout(() => setFailed(false), 2500);
    return () => clearTimeout(reset);
  }, [failed]);

  const rateAsGuest = (next: RatingValue | null) => {
    const storage = deviceStorage();
    setGuestRating(storage, slug, next);
    if (next === null || guestLineShown(storage)) return;
    markGuestLineShown(storage);
    setGuestLine(true);
  };

  const press = async (value: RatingValue) => {
    const next = current === value ? null : value;
    if (!signedIn) return rateAsGuest(next);
    setFailed(false);
    setOwn(next);
    try {
      await inOrder({
        shown: current,
        next,
        send: async () => {
          const api = await browserApi();
          if (next === null) await api.unrateGame(slug);
          else await api.rateGame(slug, next);
        },
        undo: setOwn,
      });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') {
        forgetSignedIn(deviceStorage());
        return signIn.open();
      }
      setFailed(true);
    }
  };

  return (
    <>
      <div role="group" aria-label="Rate this game" className="relative flex gap-2">
        {choices.map(({ value, label, icon }) => (
          <Button
            key={value}
            variant="icon"
            tone="toggle"
            aria-label={label}
            aria-pressed={current === value}
            onClick={() => void press(value)}
          >
            {icon}
          </Button>
        ))}
        <StatusBubble text={failed ? notSaved : ''} />
      </div>
      <div role="status" className="toast-bar">
        {guestLine && !signedIn ? (
          <p className="motion-safe:animate-sheet-up">
            <button type="button" className="min-h-11 underline" onClick={() => signIn.open()}>
              Log in
            </button>
            so your vote counts
            <Button variant="icon" aria-label="Close" onClick={() => setGuestLine(false)}>
              {closeIcon}
            </Button>
          </p>
        ) : null}
      </div>
      {signIn.sheet}
    </>
  );
}
