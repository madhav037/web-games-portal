import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ConsentBanner, ConsentBannerSpacer } from '../components/consent/consent-banner';
import { Ga4Start } from '../components/consent/ga4-start';
import { CategoryChipRow } from '../components/layout/category-chip-row';
import { ConsentFlag, RecentGamesFlag, SignedInFlag } from '../components/layout/html-flags';
import { PublicChrome } from '../components/layout/public-chrome';
import { InstallScript } from '../components/layout/install-script';
import { ServiceWorkerScript } from '../components/layout/service-worker-script';
import { SiteFooter } from '../components/layout/site-footer';
import { SiteHeader } from '../components/layout/site-header';
import { TabBar } from '../components/layout/tab-bar';
import { fontVariables } from '../lib/fonts';
import { siteMetadata } from '../lib/seo';
import './globals.css';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return siteMetadata();
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <body>
        <RecentGamesFlag />
        <SignedInFlag />
        <ConsentFlag />
        <ServiceWorkerScript />
        <InstallScript />
        <PublicChrome>
          <ConsentBanner placement="floating" />
          <SiteHeader />
          <CategoryChipRow />
        </PublicChrome>
        {children}
        <SiteFooter />
        <PublicChrome>
          <ConsentBannerSpacer />
          <TabBar />
        </PublicChrome>
        <Ga4Start />
      </body>
    </html>
  );
}
