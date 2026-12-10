import type { Metadata } from 'next';
import { GoogleSignInLanding } from '../../../components/account/google-sign-in-landing';
import { pageMetadata } from '../../../lib/seo';
import { siteName } from '../../../lib/site';

export function generateMetadata(): Metadata {
  return pageMetadata({
    path: '/sign-in/google',
    title: `Sign in with Google: ${siteName}`,
    description: `Finish signing in to ${siteName} with Google.`,
    indexable: false,
  });
}

export default function GoogleSignInPage() {
  return (
    <main className="page-container grid place-items-center py-6 md:py-8">
      <GoogleSignInLanding />
    </main>
  );
}
