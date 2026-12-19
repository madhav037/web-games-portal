import type { CSSProperties, ReactNode } from 'react';
import type { CategoryLook } from '../../lib/category-looks';
import { CategoryIcon } from './category-icon';

const sizes = {
  md: { chip: 'min-h-11 pr-4 pl-3 text-base', icon: 18 },
  sm: {
    chip: 'relative min-h-8 pr-3.5 pl-2.5 text-sm after:absolute after:-inset-y-1.5 after:inset-x-0',
    icon: 16,
  },
} as const;

type ChipProps = {
  href: string;
  look: CategoryLook;
  size?: keyof typeof sizes;
  children: ReactNode;
};

export function Chip({ href, look, size = 'md', children }: ChipProps) {
  return (
    <a
      href={href}
      style={{ '--chip': look.colour } as CSSProperties}
      className={`inline-flex items-center gap-1.5 rounded-full bg-(--chip) font-extrabold whitespace-nowrap text-on-brand motion-press ${sizes[size].chip}`}
    >
      <CategoryIcon name={look.icon} size={sizes[size].icon} />
      {children}
    </a>
  );
}
