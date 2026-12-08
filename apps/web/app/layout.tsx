import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { RecentGamesFlag } from '../components/home/keep-playing';
import { CategoryChipRow } from '../components/layout/category-chip-row';
import { HiddenOnGamePage } from '../components/layout/hidden-on-game-page';
import { SiteFooter } from '../components/layout/site-footer';
import { SiteHeader } from '../components/layout/site-header';
import { TabBar } from '../components/layout/tab-bar';
import { fontVariables } from '../lib/fonts';
import { readSiteIndexing, readSiteUrl } from '../lib/env';
import { siteMetadata } from '../lib/seo';
import './globals.css';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return siteMetadata(
    readSiteUrl(process.env.SITE_URL),
    readSiteIndexing(process.env.SITE_INDEXING),
  );
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <body>
        <RecentGamesFlag />
        <HiddenOnGamePage>
          <SiteHeader />
          <CategoryChipRow />
        </HiddenOnGamePage>
        {children}
        <SiteFooter />
        <HiddenOnGamePage>
          <TabBar />
        </HiddenOnGamePage>
      </body>
    </html>
  );
}
