import type { Metadata } from 'next';
import { WrongTurn } from '../components/errors/wrong-turn';
import { siteMetadata } from '../lib/seo';
import { siteName } from '../lib/site';
import RootLayout from './layout';

export function generateMetadata(): Metadata {
  return {
    ...siteMetadata(),
    title: `Page not found: ${siteName}`,
    description: `This page is not on ${siteName}. Head back to the free games.`,
    robots: { index: false },
  };
}

export default function GlobalNotFound() {
  return (
    <RootLayout>
      <WrongTurn />
    </RootLayout>
  );
}
