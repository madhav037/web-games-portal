import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SignedInFlag } from '../components/account/account-slot';
import { ConsentBanner, ConsentFlag } from '../components/consent/consent-banner';
import { Ga4Start } from '../components/consent/ga4-start';
import { RecentGamesFlag } from '../components/home/keep-playing';
import { CategoryChipRow } from '../components/layout/category-chip-row';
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
          <SiteHeader />
          <CategoryChipRow />
        </PublicChrome>
        {children}
        <SiteFooter />
        <PublicChrome>
          <ConsentBanner placement="floating" />
          <TabBar />
        </PublicChrome>
        <Ga4Start />
      </body>
    </html>
  );
}
