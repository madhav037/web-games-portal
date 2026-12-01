import type { CSSProperties, ReactNode } from 'react';
import type { CategoryLook } from '../../lib/categories';
import { Icon } from './icon';

type ChipProps = {
  href: string;
  look: CategoryLook;
  children: ReactNode;
};

export function Chip({ href, look, children }: ChipProps) {
  return (
    <a
      href={href}
      style={{ '--chip': look.colour } as CSSProperties}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-(--chip) pr-4 pl-3 text-base font-extrabold whitespace-nowrap text-on-brand motion-press"
    >
      <Icon name={look.icon} size={18} />
      {children}
    </a>
  );
}
