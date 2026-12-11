import type { Metadata } from 'next';
import { PrivacyPolicy } from '../../components/legal/privacy-policy';
import { legalDraft, privacyPath } from '../../lib/legal';
import { pageMetadata } from '../../lib/seo';
import { siteName } from '../../lib/site';

export const metadata: Metadata = pageMetadata({
  path: privacyPath,
  title: `Privacy policy: ${siteName}`,
  description: `What ${siteName} keeps about you, on your device and on our servers, who else handles it, and how to ask us to delete it.`,
  indexable: !legalDraft,
});

export default function PrivacyPage() {
  return <PrivacyPolicy />;
}
