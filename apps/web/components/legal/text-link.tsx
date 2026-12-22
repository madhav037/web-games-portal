import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from '../ui/icon';

type Props = { href: string; children: ReactNode; newTab?: boolean };

export function TextLink({ href, children, newTab = false }: Props) {
  return (
    <Link
      href={href}
      className="font-extrabold text-ink underline decoration-2 underline-offset-3"
      {...(newTab && { target: '_blank', rel: 'noopener noreferrer' })}
    >
      {children}
      {newTab && (
        <>
          <Icon name="newTab" size={16} className="ml-0.5 inline align-[-2px]" />
          <span className="sr-only"> (opens in a new tab)</span>
        </>
      )}
    </Link>
  );
}
