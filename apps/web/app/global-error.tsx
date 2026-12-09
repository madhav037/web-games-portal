'use client';

import dynamic from 'next/dynamic';
import { fontVariables } from '../lib/fonts';
import { siteName } from '../lib/site';
import './globals.css';

const ServerError = dynamic(() =>
  import('../components/errors/server-error').then((module) => module.ServerError),
);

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
