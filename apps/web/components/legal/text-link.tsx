import Link from 'next/link';
import type { ReactNode } from 'react';

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="font-extrabold text-ink underline decoration-2 underline-offset-3 focus-ring"
    >
      {children}
    </Link>
  );
}
