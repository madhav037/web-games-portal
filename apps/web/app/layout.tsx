import type { Metadata } from 'next';
import { Fredoka, Nunito } from 'next/font/google';
import type { ReactNode } from 'react';
import { CategoryChipRow } from '../components/layout/category-chip-row';
import { HiddenOnGamePage } from '../components/layout/hidden-on-game-page';
import { SiteFooter } from '../components/layout/site-footer';
import { SiteHeader } from '../components/layout/site-header';
import { TabBar } from '../components/layout/tab-bar';
import { siteName } from '../lib/site';
import './globals.css';

const fredoka = Fredoka({
  weight: ['600', '700'],
  subsets: ['latin'],
  variable: '--font-fredoka',
});

const nunito = Nunito({
  weight: ['600', '700', '800'],
  subsets: ['latin'],
  variable: '--font-nunito',
});

export const metadata: Metadata = {
  title: siteName,
  applicationName: siteName,
  description: 'Free browser games, instant play.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${fredoka.variable} ${nunito.variable}`}>
      <body>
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
