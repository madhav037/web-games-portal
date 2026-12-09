import type { Game, GameDetail } from '@wgp/api-contract';
import { appIconSizes } from './app-icon';
import { listingPageSize } from './games';
import { absoluteUrl } from './seo';
import { siteName } from './site';

type Step = { name: string; path: string };
type ListedGame = Pick<Game, 'slug' | 'title'>;

const gamePath = (slug: string) => `/game/${slug}`;

export function videoGame(game: GameDetail, siteUrl?: string) {
  return {
    '@type': 'VideoGame',
    name: game.title,
    ...(game.description ? { description: game.description } : {}),
    url: absoluteUrl(gamePath(game.slug), siteUrl),
    image: game.thumbnailUrl,
    genre: game.categories.map(({ name }) => name),
    gamePlatform: 'Web browser',
    applicationCategory: 'Game',
    isAccessibleForFree: true,
  };
}

export function breadcrumbs(steps: Step[], siteUrl?: string) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: 'Home', path: '/' }, ...steps].map(({ name, path }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item: absoluteUrl(path, siteUrl),
    })),
  };
}

export function gameList(games: ListedGame[], siteUrl?: string) {
  return {
    '@type': 'ItemList',
    itemListElement: games.map(({ slug, title }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: title,
      url: absoluteUrl(gamePath(slug), siteUrl),
    })),
  };
}

export function gamePageGraph(game: GameDetail, siteUrl?: string) {
  const category = game.categories.slice(0, 1).map(({ slug, name }) => ({
    name,
    path: `/category/${slug}`,
  }));
  return [
    videoGame(game, siteUrl),
    breadcrumbs([...category, { name: game.title, path: gamePath(game.slug) }], siteUrl),
  ];
}

export function listingPageGraph(listing: Step, games: ListedGame[], siteUrl?: string) {
  return [breadcrumbs([listing], siteUrl), gameList(games.slice(0, listingPageSize), siteUrl)];
}

export function siteIdentity(siteUrl?: string) {
  const url = absoluteUrl('/', siteUrl);
  return [
    {
      '@type': 'Organization',
      name: siteName,
      url,
      logo: absoluteUrl(`/icon/${Math.max(...appIconSizes)}`, siteUrl),
    },
    {
      '@type': 'WebSite',
      name: siteName,
      url,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${absoluteUrl('/search', siteUrl)}?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ];
}
