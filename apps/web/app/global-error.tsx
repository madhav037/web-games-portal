'use client';

import { fontVariables } from '../lib/fonts';
import { siteName } from '../lib/site';
import ErrorPage from './error';
import './globals.css';

export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" className={fontVariables}>
      <body>
        <title>{siteName}</title>
        <ErrorPage {...props} />
      </body>
    </html>
  );
}
