'use client';

import { lazyComponent } from '../../lib/lazy-component';

export const LazyKeepPlayingSlot = lazyComponent(() =>
  import('./keep-playing').then(({ KeepPlayingSlot }) => KeepPlayingSlot),
);
