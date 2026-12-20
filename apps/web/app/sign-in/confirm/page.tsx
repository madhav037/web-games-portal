import type { Metadata } from 'next';
import { ConfirmSignIn } from '../../../components/account/confirm-sign-in';
import { listPicksOrNone } from '../../../lib/games';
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

export default async function ConfirmSignInPage() {
  return (
    <main className="page-container py-4 md:py-6">
      <ConfirmSignIn art={await listPicksOrNone(3)} />
    </main>
  );
}
