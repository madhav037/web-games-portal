import type { GamesLike, GamesLikeItem } from '@wgp/api-contract';
import { devicesOf } from './plays-on';
import { isIndexableTag } from './seo';
import { siteName } from './site';

const answeredMatches = 3;

const listed = new Intl.ListFormat('en', { type: 'conjunction' });

function mostShared<T extends { slug: string; name: string }>(
  own: T[],
  sharedBy: { slug: string }[][],
): T[] {
  const counts = own.map((item) => ({
    item,
    count: sharedBy.filter((shared) => shared.some(({ slug }) => slug === item.slug)).length,
  }));
  const top = Math.max(0, ...counts.map(({ count }) => count));
  return top === 0 ? [] : counts.filter(({ count }) => count === top).map(({ item }) => item);
}

export function answerSentence({ game, games }: GamesLike): string {
  const first = games.slice(0, answeredMatches);
  const [category] = mostShared(
    game.categories,
    first.map(({ sharedCategories }) => sharedCategories),
  );
  const tags = mostShared(
    game.tags,
    first.map(({ sharedTags }) => sharedTags),
  );
  const shared = [
    ...(category ? [`its ${category.name} Category`] : []),
    ...(tags.length > 0
      ? [`its ${listed.format(tags.map(({ name }) => name))} ${tags.length === 1 ? 'Tag' : 'Tags'}`]
      : []),
  ].join(' and ');
  const titles = listed.format(first.map(({ title }) => title));
  const opening =
    first.length === 1
      ? `The closest match to ${game.title} on ${siteName} is ${titles}: it shares`
      : `The closest matches to ${game.title} on ${siteName} are ${titles}: they share`;
  return `${opening} ${shared}.`;
}

export function sharesLine(item: GamesLikeItem): string {
  const names = [...item.sharedCategories, ...item.sharedTags].map(({ name }) => name);
  const devices = devicesOf(item);
  return [`Shares ${names.join(', ')}`, ...(devices ? [devices] : [])].join(' · ');
}

export function browseMoreLinks({ categories, tags }: GamesLike['game']) {
  return [
    ...categories.map(({ slug, name }) => ({ href: `/category/${slug}`, name })),
    ...tags.filter(isIndexableTag).map(({ slug, name }) => ({ href: `/tag/${slug}`, name })),
  ];
}
