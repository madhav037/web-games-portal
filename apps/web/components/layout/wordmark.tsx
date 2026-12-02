import Link from 'next/link';
import { siteName } from '../../lib/site';
import { Icon } from '../ui/icon';

export function Wordmark() {
  return (
    <Link
      href="/"
      className="inline-flex min-h-11 items-center gap-1 font-display text-display-xl font-bold lowercase"
    >
      {siteName}
      <Icon name="play" size={18} className="fill-current text-tomato" />
    </Link>
  );
}
