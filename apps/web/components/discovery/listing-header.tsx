import type { CSSProperties } from 'react';
import type { CategoryLook } from '../../lib/category-looks';
import { countGames } from '../../lib/games';
import { CategoryIcon } from '../ui/category-icon';

export function ListingHeader({
  title,
  gameCount,
  look,
}: {
  title: string;
  gameCount: number;
  look?: CategoryLook;
}) {
  const counted = countGames(gameCount);
  if (!look) {
    return (
      <header className="mb-5 md:mb-6">
        <h1 className="text-display-xl">{title}</h1>
        <p className="mt-1.5 font-bold text-soft">{counted}, every one free</p>
      </header>
    );
  }
  return (
    <header
      style={{ '--cat': look.colour } as CSSProperties}
      className="mb-5 flex items-center gap-3 rounded-xl bg-(--cat) px-5 py-5 text-on-brand md:mb-6 md:gap-4 md:px-8 md:py-7"
    >
      <CategoryIcon name={look.icon} size={24} className="shrink-0" />
      <div>
        <h1 className="text-display-xl">{title}</h1>
        <p className="mt-1 font-bold">{counted}, every one free</p>
      </div>
    </header>
  );
}
