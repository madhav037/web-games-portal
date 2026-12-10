import type { Metadata } from 'next';
import { ContactUs } from '../../components/legal/contact-us';
import { contactPage, legalDraft } from '../../lib/legal';
import { pageMetadata } from '../../lib/seo';
import { siteName } from '../../lib/site';

export const metadata: Metadata = pageMetadata({
  path: contactPage.path,
  title: `Contact us: ${siteName}`,
  description: `How to email ${siteName} about a game, your privacy or your Account. You don't need an Account to write to us.`,
  indexable: !legalDraft,
});

export default function ContactPage() {
  return <ContactUs />;
}
