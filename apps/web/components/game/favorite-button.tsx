'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import { type ReactNode, useEffect, useState } from 'react';
import { forgetSignedIn } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { rememberPendingFavorite } from '../../lib/favorites';
import { useSignedIn } from '../../lib/use-signed-in';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { Button } from '../ui/button';
import { notSaved, StatusBubble } from '../ui/status-bubble';

export function FavoriteButton({ slug, icon }: { slug: string; icon: ReactNode }) {
  const signedIn = useSignedIn();
  const [saved, setSaved] = useState<{ slug: string; on: boolean }>();
  const [failed, setFailed] = useState(false);
  const signIn = useSignInSheet();
  const on = signedIn && saved?.slug === slug && saved.on;

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    browserApi(controller.signal)
      .then((api) => api.getLibrary())
      .then(({ favorites }) =>
        setSaved((pressed) =>
          pressed?.slug === slug
            ? pressed
            : { slug, on: favorites.some((game) => game.slug === slug) },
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

  const askToSignIn = () => {
    rememberPendingFavorite(deviceStorage(), slug);
    signIn.open('heart');
  };

  const toggle = async () => {
    if (!signedIn) return askToSignIn();
    setFailed(false);
    setSaved({ slug, on: !on });
    try {
      const api = await browserApi();
      if (on) await api.removeFavorite(slug);
      else await api.addFavorite(slug);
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
        {icon}
      </Button>
      <StatusBubble text={failed ? notSaved : ''} />
      {signIn.sheet}
    </span>
  );
}
