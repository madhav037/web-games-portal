import type { Game, GamesLikePage, Tag } from '@wgp/api-contract';
import type { Metadata, MetadataRoute } from 'next';
import { readSiteIndexing, readSiteUrl } from './env';
import { legalDraft, legalPages } from './legal';
import { gamePath } from './game-path';
import { friendLinksPrefix, friendsPath } from './friend-path';
import { roomsPrefix } from './room-path';
import { siteName, siteTagline } from './site';
import { swipePath } from './swipe-path';

export const socialCard = {
  url: '/social-card.png',
  width: 1200,
  height: 630,
  alt: `${siteName}: ${siteTagline}`,
};

export const minIndexableTagGames = 3;

export const isIndexableTag = ({ gameCount }: Pick<Tag, 'gameCount'>) =>
  gameCount >= minIndexableTagGames;

export const tagTitle = ({ name }: Pick<Tag, 'name'>) =>
  `${name.charAt(0).toUpperCase()}${name.slice(1)} games`;

const aiSearchCrawlers = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'ClaudeBot',
  'Applebot',
];

const indexingSwitch = () => readSiteIndexing(process.env.SITE_INDEXING);

const hiddenPaths = ['/admin', '/surprise', roomsPrefix, friendsPath, friendLinksPrefix, swipePath];

export function robotsRules(indexing = indexingSwitch(), siteUrl?: string): MetadataRoute.Robots {
  if (!indexing) return { rules: [{ userAgent: '*', disallow: '/' }] };
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: hiddenPaths },
      { userAgent: aiSearchCrawlers, allow: '/', disallow: hiddenPaths },
    ],
    sitemap: absoluteUrl('/sitemap.xml', siteUrl),
  };
}

function robotsMeta(indexing: boolean, indexable: boolean): Metadata['robots'] {
  return { index: indexing && indexable, follow: indexing };
}

export function siteMetadata(
  siteUrl = readSiteUrl(process.env.SITE_URL),
  indexing = indexingSwitch(),
): Metadata {
  return {
    metadataBase: new URL(siteUrl),
    applicationName: siteName,
    title: siteName,
    description: siteTagline,
    robots: robotsMeta(indexing, true),
    openGraph: { type: 'website', siteName, images: [socialCard] },
    twitter: { card: 'summary_large_image', images: [socialCard] },
  };
}

type Page = {
  path: string;
  title: string;
  description: string;
  image?: string;
  indexable?: boolean;
};

export function pageMetadata(
  { path, title, description, image, indexable = true }: Page,
  indexing = indexingSwitch(),
): Metadata {
  const images = [image ? { url: image, alt: title } : socialCard];
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: robotsMeta(indexing, indexable),
    openGraph: { type: 'website', siteName, url: path, title, description, images },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}

export const gamesLikePath = (slug: string) => `/games-like/${slug}`;

const namedGamesInDescription = 3;
const listNames = new Intl.ListFormat('en-GB', { type: 'conjunction' });

export function gamesLikeCopy({
  game,
  games,
}: {
  game: Pick<Game, 'title'>;
  games: Pick<Game, 'title'>[];
}): { title: string; description: string } {
  const named = games.slice(0, namedGamesInDescription).map(({ title }) => title);
  const offer =
    games.length > named.length
      ? `${listNames.format([...named, 'more'])} free games`
      : `${listNames.format(named)}, free`;
  return {
    title: `Games like ${game.title}: ${games.length} free ${games.length === 1 ? 'game' : 'games'} to play now on ${siteName}`,
    description: `Like ${game.title}? Try ${offer} in your browser on ${siteName}. No downloads, no sign-up.`,
  };
}

export const twoPlayerPath = '/two-player';

export function absoluteUrl(path: string, siteUrl = readSiteUrl(process.env.SITE_URL)): string {
  return new URL(path, siteUrl).href.replace(/\/$/, '');
}

export function gameSitemap(
  games: Pick<Game, 'slug' | 'updatedAt'>[],
  siteUrl?: string,
): MetadataRoute.Sitemap {
  return games.map(({ slug, updatedAt }) => ({
    url: absoluteUrl(gamePath(slug), siteUrl),
    lastModified: updatedAt,
  }));
}

export function pageSitemap(
  categories: { slug: string }[],
  tags: Pick<Tag, 'slug' | 'gameCount'>[],
  siteUrl?: string,
  draft = legalDraft,
): MetadataRoute.Sitemap {
  return [
    '/',
    '/browse',
    twoPlayerPath,
    ...(draft ? [] : legalPages.map(({ path }) => path)),
    ...categories.map(({ slug }) => `/category/${slug}`),
    ...tags.filter(isIndexableTag).map(({ slug }) => `/tag/${slug}`),
  ].map((path) => ({ url: absoluteUrl(path, siteUrl) }));
}

export function gamesLikeSitemap(
  pages: Pick<GamesLikePage, 'slug'>[],
  siteUrl?: string,
): MetadataRoute.Sitemap {
  return pages.map(({ slug }) => ({ url: absoluteUrl(gamesLikePath(slug), siteUrl) }));
}

export const sitemapIds = ['games', 'pages', 'games-like'] as const;

export function sitemapIndex(siteUrl?: string): string {
  const entries = sitemapIds.map(
    (id) =>
      `<sitemap><loc>${absoluteUrl(`/sitemaps/${id}/sitemap.xml`, siteUrl)}</loc></sitemap>\n`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('')}</sitemapindex>
`;
}
