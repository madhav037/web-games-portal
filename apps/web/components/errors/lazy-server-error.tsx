'use client';

import { lazyComponent } from '../../lib/lazy-component';

export const LazyServerError = lazyComponent(() =>
  import('./server-error').then(({ ServerError }) => ServerError),
);
