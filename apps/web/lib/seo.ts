import type { Tag } from '@wgp/api-contract';
import type { Metadata, MetadataRoute } from 'next';
import { readSiteIndexing, readSiteUrl } from './env';
import { siteName, siteTagline } from './site';

export const socialCard = {
  url: '/social-card.png',
  width: 1200,
  height: 630,
  alt: `${siteName}: ${siteTagline}`,
};

export const minIndexableTagGames = 3;

export const isIndexableTag = ({ gameCount }: Pick<Tag, 'gameCount'>) =>
  gameCount >= minIndexableTagGames;

const aiSearchCrawlers = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'ClaudeBot',
  'Applebot',
];

const indexingSwitch = () => readSiteIndexing(process.env.SITE_INDEXING);

export function robotsRules(indexing = indexingSwitch()): MetadataRoute.Robots {
  if (!indexing) return { rules: [{ userAgent: '*', disallow: '/' }] };
  return {
    rules: [
      { userAgent: '*', allow: '/' },
      { userAgent: aiSearchCrawlers, allow: '/' },
    ],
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

export function absoluteUrl(path: string, siteUrl = readSiteUrl(process.env.SITE_URL)): string {
  return new URL(path, siteUrl).href.replace(/\/$/, '');
}
