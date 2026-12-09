'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { isGamePath } from '../lib/game-path';

const ServerError = dynamic(() =>
  import('../components/errors/server-error').then((module) => module.ServerError),
);

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return <ServerError retry={retry} gameBar={isGamePath(usePathname())} />;
}
