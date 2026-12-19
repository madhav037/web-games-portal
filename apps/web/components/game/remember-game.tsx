'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import { useEffect } from 'react';
import { forgetSignedIn, readSignedInLetter } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { type RecentGame, recentGamesFlag, rememberGame } from '../../lib/recent-games';

export function RememberGame({
  game: { slug, title, thumbnailUrl, thumbnailSrcSet, squareThumbnailUrl, squareThumbnailSrcSet },
}: {
  game: RecentGame;
}) {
  useEffect(() => {
    const remember = () => {
      rememberGame(deviceStorage(), {
        slug,
        title,
        thumbnailUrl,
        thumbnailSrcSet,
        squareThumbnailUrl,
        squareThumbnailSrcSet,
      });
      recentGamesFlag.set(true);
    };
    if (readSignedInLetter(deviceStorage()) === null) return remember();
    browserApi()
      .then((api) => api.markPlayed(slug))
      .then(remember)
      .catch((error: unknown) => {
        if (!(error instanceof ApiError && error.code === 'NOT_SIGNED_IN')) return;
        forgetSignedIn(deviceStorage());
        remember();
      });
  }, [slug, title, thumbnailUrl, thumbnailSrcSet, squareThumbnailUrl, squareThumbnailSrcSet]);
  return null;
}
