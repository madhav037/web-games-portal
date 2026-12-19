'use client';

import { lazyComponent } from '../../lib/lazy-component';

export const LazyQuickPicks = lazyComponent(() =>
  import('./quick-picks').then(({ QuickPicks }) => QuickPicks),
);
