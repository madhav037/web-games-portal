'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '../ui/icon';

const tabs: { href: string; label: string; icon: IconName }[] = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/browse', label: 'Browse', icon: 'browse' },
  { href: '/search', label: 'Search', icon: 'search' },
  { href: '/recent', label: 'Recent', icon: 'recent' },
];

const isCurrent = (href: string, pathname: string) =>
  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

export function TabBar() {
  const pathname = usePathname();
  return (
    <>
      <div aria-hidden="true" className="h-26 md:hidden" />
      <nav
        aria-label="Main"
        className="fixed inset-x-3 bottom-3 z-10 rounded-lg bg-bar p-1.5 shadow-float md:hidden"
      >
        <ul className="grid grid-cols-4 gap-1">
          {tabs.map(({ href, label, icon }) => {
            const current = isCurrent(href, pathname);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={current ? 'page' : undefined}
                  className={`flex min-h-11 flex-col items-center gap-px rounded-md pt-1.5 pb-1 text-xs font-extrabold ${current ? 'bg-sun text-on-brand' : 'text-white'}`}
                >
                  <Icon name={icon} size={22} />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
