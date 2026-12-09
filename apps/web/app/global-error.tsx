'use client';

import { LazyServerError } from '../components/errors/lazy-server-error';
import { fontVariables } from '../lib/fonts';
import { siteName } from '../lib/site';
import './globals.css';

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" className={fontVariables}>
      <body>
        <title>{siteName}</title>
        <LazyServerError retry={retry} gameBar />
      </body>
    </html>
  );
}
