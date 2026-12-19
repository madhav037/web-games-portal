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
import { useDeviceList } from '../../lib/use-device-list';
import { useSignedIn } from '../../lib/use-signed-in';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { Button } from '../ui/button';
import { notSaved, StatusBubble } from '../ui/status-bubble';

interface Props {
  slug: string;
  likedPercent: number | null;
  likeIcon: ReactNode;
  dislikeIcon: ReactNode;
}

export function RatingButtons({ slug, likedPercent, likeIcon, dislikeIcon }: Props) {
  const choices = [
    { value: 1, label: 'Like', icon: likeIcon },
    { value: -1, label: 'Dislike', icon: dislikeIcon },
  ] as const;
  const signedIn = useSignedIn();
  const [own, setOwn] = useState<{ slug: string; value: RatingValue | null }>();
  const [failed, setFailed] = useState(false);
  const [guestLine, setGuestLine] = useState(false);
  const signIn = useSignInSheet();
  const onDevice = useDeviceList(guestRatings);
  const accountValue = own?.slug === slug ? own.value : null;
  const current = signedIn ? accountValue : guestRatingOf(onDevice ?? [], slug);

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    browserApi(controller.signal)
      .then((api) => api.getOwnRatings([slug]))
      .then((ratings) =>
        setOwn((pressed) =>
          pressed?.slug === slug ? pressed : { slug, value: ratings[0]?.value ?? null },
        ),
      )
      .catch(() => undefined);
    return () => controller.abort();
  }, [signedIn, slug]);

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
    setOwn({ slug, value: next });
    try {
      const api = await browserApi();
      if (next === null) await api.unrateGame(slug);
      else await api.rateGame(slug, next);
    } catch (error) {
      setOwn({ slug, value: current });
      if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') {
        forgetSignedIn(deviceStorage());
        return signIn.open();
      }
      setFailed(true);
    }
  };

  return (
    <div className="relative flex flex-wrap items-center gap-x-3 max-md:basis-full">
      <div role="group" aria-label="Rate this game" className="flex gap-2">
        {choices.map(({ value, label, icon }) => (
          <Button
            key={value}
            variant="outline"
            size="sm"
            aria-pressed={current === value}
            onClick={() => void press(value)}
          >
            {icon}
            {label}
          </Button>
        ))}
      </div>
      {likedPercent === null ? null : (
        <p className="font-display font-bold">{`${likedPercent}% liked`}</p>
      )}
      <p role="status" className="basis-full text-sm text-soft">
        {guestLine && !signedIn ? (
          <>
            <button
              type="button"
              className="min-h-11 font-bold text-ink underline"
              onClick={() => signIn.open()}
            >
              Sign in
            </button>{' '}
            so your vote counts
          </>
        ) : null}
      </p>
      <StatusBubble text={failed ? notSaved : ''} />
      {signIn.sheet}
    </div>
  );
}
