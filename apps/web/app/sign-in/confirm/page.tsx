import type { Metadata } from 'next';
import { ConfirmSignIn } from '../../../components/account/confirm-sign-in';
import { pageMetadata } from '../../../lib/seo';
import { siteName } from '../../../lib/site';

export function generateMetadata(): Metadata {
  return {
    ...pageMetadata({
      path: '/sign-in/confirm',
      title: `Sign in: ${siteName}`,
      description: `Finish signing in to ${siteName} on this device.`,
      indexable: false,
    }),
    referrer: 'no-referrer',
  };
}

export default function ConfirmSignInPage() {
  return (
    <main className="page-container grid place-items-center py-6 md:py-8">
      <ConfirmSignIn />
    </main>
  );
}
