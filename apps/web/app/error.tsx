'use client';

import { usePathname } from 'next/navigation';
import { ServerError } from '../components/errors/server-error';
import { isGamePath } from '../lib/game-path';

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return <ServerError retry={retry} gameBar={isGamePath(usePathname())} />;
}
