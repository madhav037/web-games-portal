'use client';

import { ApiError, type RatingValue } from '@wgp/api-contract';
import { useEffect, useState } from 'react';
import { forgetSignedIn } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { useSignedIn } from '../../lib/use-signed-in';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { notSaved, StatusBubble } from '../ui/status-bubble';

const choices = [
  { value: 1, label: 'Like', icon: 'like' },
  { value: -1, label: 'Dislike', icon: 'dislike' },
] as const;

interface Props {
  slug: string;
  likedPercent: number | null;
}

export function RatingButtons({ slug, likedPercent }: Props) {
  const signedIn = useSignedIn();
  const [own, setOwn] = useState<{ slug: string; value: RatingValue | null }>();
  const [failed, setFailed] = useState(false);
  const signIn = useSignInSheet();
  const current = signedIn && own?.slug === slug ? own.value : null;

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    browserApi(controller.signal)
      .getOwnRatings([slug])
      .then((ratings) => setOwn({ slug, value: ratings[0]?.value ?? null }))
      .catch(() => undefined);
    return () => controller.abort();
  }, [signedIn, slug]);

  useEffect(() => {
    if (!failed) return;
    const reset = setTimeout(() => setFailed(false), 2500);
    return () => clearTimeout(reset);
  }, [failed]);

  const press = async (value: RatingValue) => {
    if (!signedIn) return signIn.open();
    const next = current === value ? null : value;
    setFailed(false);
    setOwn({ slug, value: next });
    try {
      if (next === null) await browserApi().unrateGame(slug);
      else await browserApi().rateGame(slug, next);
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
    <div className="relative flex items-center gap-x-3 max-md:basis-full">
      <div role="group" aria-label="Rate this game" className="flex gap-2">
        {choices.map(({ value, label, icon }) => (
          <Button
            key={value}
            variant="outline"
            size="sm"
            aria-pressed={current === value}
            onClick={() => void press(value)}
          >
            <Icon
              name={icon}
              size={20}
              className={current === value ? 'fill-current' : undefined}
            />
            {label}
          </Button>
        ))}
      </div>
      {likedPercent === null ? null : (
        <p className="font-display font-bold">{`${likedPercent}% liked`}</p>
      )}
      <StatusBubble text={failed ? notSaved : ''} />
      {signIn.sheet}
    </div>
  );
}
