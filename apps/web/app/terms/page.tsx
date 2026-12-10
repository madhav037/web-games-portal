import type { Metadata } from 'next';
import { TermsOfUse } from '../../components/legal/terms-of-use';
import { legalDraft, termsPage } from '../../lib/legal';
import { pageMetadata } from '../../lib/seo';
import { siteName } from '../../lib/site';

export const metadata: Metadata = pageMetadata({
  path: termsPage.path,
  title: `Terms of use: ${siteName}`,
  description: `The rules for using ${siteName}: free games from outside Feeds, Accounts for people 13 and older, and how rights holders reach us.`,
  indexable: !legalDraft,
});

export default function TermsPage() {
  return <TermsOfUse />;
}
