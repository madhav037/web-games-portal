'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

const isCurrent = (href: string, pathname: string) =>
  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

export function TabLink({ href, children }: { href: string; children: ReactNode }) {
  const current = isCurrent(href, usePathname());
  return (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      className={`flex min-h-11 flex-col items-center gap-px rounded-md pt-1.5 pb-1 text-xs font-extrabold ${current ? 'bg-sun text-on-brand' : 'text-white'}`}
    >
      {children}
    </Link>
  );
}
