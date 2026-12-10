import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminShell } from '../../components/admin/admin-shell';
import { WrongTurn } from '../../components/errors/wrong-turn';
import { CategoryChipRow } from '../../components/layout/category-chip-row';
import { SiteHeader } from '../../components/layout/site-header';
import { TabBar } from '../../components/layout/tab-bar';
import { siteName } from '../../lib/site';

export const metadata: Metadata = {
  title: `Admin: ${siteName}`,
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AdminShell
      notFoundPage={
        <>
          <SiteHeader />
          <CategoryChipRow />
          <WrongTurn />
          <TabBar />
        </>
      }
    >
      {children}
    </AdminShell>
  );
}
