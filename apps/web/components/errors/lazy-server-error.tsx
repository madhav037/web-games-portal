'use client';

import dynamic from 'next/dynamic';

export const LazyServerError = dynamic(() =>
  import('./server-error').then(({ ServerError }) => ServerError),
);
