import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { Icon, type IconName } from './icon';

type ChipProps = {
  href: string;
  colour: string;
  icon: IconName;
  children: ReactNode;
};

export function Chip({ href, colour, icon, children }: ChipProps) {
  return (
    <Link
      href={href}
      style={{ '--chip': colour } as CSSProperties}
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-(--chip) pr-4 pl-3 text-base font-extrabold whitespace-nowrap text-on-brand motion-press"
    >
      <Icon name={icon} size={18} />
      {children}
    </Link>
  );
}
