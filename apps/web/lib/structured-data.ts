import type { Game, GameDetail } from '@wgp/api-contract';
import { largestAppIconSize } from './app-icon';
import { listingPageSize } from './games';
import { gamePath } from './game-path';
import { absoluteUrl } from './seo';
import { shareImage } from './thumbnails';
import { siteName } from './site';

type Step = { name: string; path: string };
type ListedGame = Pick<Game, 'slug' | 'title'>;

function videoGame(game: GameDetail, siteUrl?: string) {
  return {
    '@type': 'VideoGame',
    name: game.title,
    ...(game.description ? { description: game.description } : {}),
    url: absoluteUrl(gamePath(game.slug), siteUrl),
    image: shareImage(game),
    genre: game.categories.map(({ name }) => name),
    gamePlatform: 'Web browser',
    applicationCategory: 'GameApplication',
    isAccessibleForFree: true,
  };
}

function breadcrumbs(steps: Step[], siteUrl?: string) {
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

function gameList(games: ListedGame[], siteUrl?: string) {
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

export function listingPageGraph(trail: Step | Step[], games: ListedGame[], siteUrl?: string) {
  return [breadcrumbs([trail].flat(), siteUrl), gameList(games.slice(0, listingPageSize), siteUrl)];
}

export function homePageGraph(siteUrl?: string) {
  const url = absoluteUrl('/', siteUrl);
  return [
    {
      '@type': 'Organization',
      name: siteName,
      url,
      logo: absoluteUrl(`/icon/${largestAppIconSize}`, siteUrl),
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
