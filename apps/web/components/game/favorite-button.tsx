'use client';

import { ApiError } from '@wgp/api-contract';
import { useEffect, useState } from 'react';
import { forgetSignedIn } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { rememberPendingFavorite } from '../../lib/favorites';
import { type AccountRead, useAccountAnswer } from '../../lib/use-account-answer';
import { useSignedIn } from '../../lib/use-signed-in';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { notSaved, StatusBubble } from '../ui/status-bubble';

const readSaved: AccountRead<boolean> = async (slug, signal) =>
  (await browserApi(signal).getLibrary()).favorites.some((game) => game.slug === slug);

export function FavoriteButton({ slug }: { slug: string }) {
  const signedIn = useSignedIn();
  const [saved, setSaved] = useAccountAnswer(signedIn, slug, readSaved);
  const [failed, setFailed] = useState(false);
  const signIn = useSignInSheet();
  const on = signedIn && saved === true;

  useEffect(() => {
    if (!failed) return;
    const reset = setTimeout(() => setFailed(false), 2500);
    return () => clearTimeout(reset);
  }, [failed]);

  const askToSignIn = () => {
    rememberPendingFavorite(deviceStorage(), slug);
    signIn.open('heart');
  };

  const toggle = async () => {
    if (!signedIn) return askToSignIn();
    setFailed(false);
    setSaved(!on);
    try {
      if (on) await browserApi().removeFavorite(slug);
      else await browserApi().addFavorite(slug);
    } catch (error) {
      setSaved(on);
      if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') {
        forgetSignedIn(deviceStorage());
        return askToSignIn();
      }
      setFailed(true);
    }
  };

  return (
    <span className="relative">
      <Button
        variant="icon"
        tone="outline"
        aria-label={on ? 'Remove from Favorites' : 'Add to Favorites'}
        aria-pressed={on}
        onClick={() => void toggle()}
      >
        <Icon name="heart" size={20} className={on ? 'fill-tomato text-tomato' : undefined} />
      </Button>
      <StatusBubble text={failed ? notSaved : ''} />
      {signIn.sheet}
    </span>
  );
}
