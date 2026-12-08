import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { RecentGamesFlag } from '../components/home/keep-playing';
import { CategoryChipRow } from '../components/layout/category-chip-row';
import { HiddenOnGamePage } from '../components/layout/hidden-on-game-page';
import { ServiceWorkerScript } from '../components/layout/service-worker-script';
import { SiteFooter } from '../components/layout/site-footer';
import { SiteHeader } from '../components/layout/site-header';
import { TabBar } from '../components/layout/tab-bar';
import { fontVariables } from '../lib/fonts';
import { siteName } from '../lib/site';
import './globals.css';

export const metadata: Metadata = {
  title: siteName,
  applicationName: siteName,
  description: 'Free browser games, instant play.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <body>
        <RecentGamesFlag />
        <ServiceWorkerScript />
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
