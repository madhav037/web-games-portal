'use client';

import { ServerError } from '../components/errors/server-error';
import { fontVariables } from '../lib/fonts';
import { siteName } from '../lib/site';
import './globals.css';

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" className={fontVariables}>
      <body>
        <title>{siteName}</title>
        <ServerError retry={retry} gameBar />
      </body>
    </html>
  );
}
