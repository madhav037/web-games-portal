'use client';

import { ApiError } from '@wgp/api-contract';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { forgetSignedIn, readSignedInLetter, subscribeToSignedIn } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { rememberPendingFavorite } from '../../lib/favorites';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { StatusBubble } from '../ui/status-bubble';

const notSaved = "Couldn't save right now, try again";
const signedInSnapshot = () => readSignedInLetter(deviceStorage()) !== null;

export function FavoriteButton({ slug }: { slug: string }) {
  const signedIn = useSyncExternalStore(subscribeToSignedIn, signedInSnapshot, () => false);
  const [saved, setSaved] = useState<{ slug: string; on: boolean }>();
  const [failed, setFailed] = useState(false);
  const signIn = useSignInSheet();
  const on = signedIn && saved?.slug === slug && saved.on;

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    browserApi(controller.signal)
      .getLibrary()
      .then(({ favorites }) => setSaved({ slug, on: favorites.some((game) => game.slug === slug) }))
      .catch(() => undefined);
    return () => controller.abort();
  }, [signedIn, slug]);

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
    setSaved({ slug, on: !on });
    try {
      if (on) await browserApi().removeFavorite(slug);
      else await browserApi().addFavorite(slug);
    } catch (error) {
      setSaved({ slug, on });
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
