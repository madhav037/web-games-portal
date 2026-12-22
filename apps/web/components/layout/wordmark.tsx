import Link from 'next/link';
import { siteName } from '../../lib/site';
import { Icon } from '../ui/icon';

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      className={`inline-flex min-h-11 items-center gap-1 font-display font-bold lowercase ${
        compact ? 'text-display-lg md:text-display-xl' : 'text-display-xl'
      }`}
    >
      {siteName}
      <Icon name="play" size={18} className="fill-current text-tomato" />
    </Link>
  );
}
