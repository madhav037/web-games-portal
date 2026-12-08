import type { Metadata, MetadataRoute } from 'next';
import { readSiteIndexing } from './env';
import { siteName } from './site';

export const socialCard = {
  url: '/social-card.png',
  width: 1200,
  height: 630,
  alt: `${siteName}: free browser games`,
};

const aiSearchCrawlers = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'ClaudeBot',
  'Applebot',
];

export function robotsRules(indexing: boolean): MetadataRoute.Robots {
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

export function siteMetadata(siteUrl: string, indexing: boolean): Metadata {
  return {
    metadataBase: new URL(siteUrl),
    applicationName: siteName,
    title: siteName,
    description: 'Free browser games, instant play.',
    robots: robotsMeta(indexing, true),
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
  indexing = readSiteIndexing(process.env.SITE_INDEXING),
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
