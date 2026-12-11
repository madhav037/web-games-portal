import type { GamesLike, GamesLikeItem } from '@wgp/api-contract';
import { devicesOf } from './plays-on';
import { isIndexableTag, tagTitle } from './seo';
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

const namesOf = (items: { name: string }[]) =>
  items.length > 0 ? items.map(({ name }) => name).join(', ') : null;

const playedThisWeek = (minutes: number) =>
  `${minutes.toLocaleString('en-US')} ${minutes === 1 ? 'minute' : 'minutes'} played this week`;

export function matchFacts(item: GamesLikeItem) {
  return {
    categories: namesOf(item.sharedCategories),
    tags: namesOf(item.sharedTags),
    devices: devicesOf(item),
    played: item.minutesThisWeek === null ? null : playedThisWeek(item.minutesThisWeek),
  };
}

export function browseMoreLinks({ categories, tags }: GamesLike['game']) {
  return {
    categories: categories.map(({ slug, name }) => ({ href: `/category/${slug}`, slug, name })),
    tags: tags
      .filter(isIndexableTag)
      .map((tag) => ({ href: `/tag/${tag.slug}`, name: tagTitle(tag) })),
  };
}
