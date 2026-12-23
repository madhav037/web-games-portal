import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AdSlot } from '../../../components/ads/ad-slot';
import { LazyAdsStart } from '../../../components/ads/lazy-ads-start';
import { TextLink } from '../../../components/legal/text-link';
import { adPlacements } from '../../../lib/ad-placements';
import { adsenseClient } from '../../../lib/ads';

const ciAdsenseClient = 'ca-pub-0000000000000000';

export const metadata: Metadata = { title: 'Ad spaces test', robots: { index: false } };

type Params = { params: Promise<{ step?: string[] }> };

export default async function AdsTestPage({ params }: Params) {
  const { step } = await params;
  if (adsenseClient !== ciAdsenseClient || (step && step.join('/') !== 'next')) notFound();
  return (
    <main className="page-container space-y-6 py-6">
      <h1 className="text-display-lg">Ad spaces test</h1>
      <TextLink href={step ? '/ads-test' : '/ads-test/next'}>
        {step ? 'First test page' : 'Next test page'}
      </TextLink>
      {adPlacements.map((placement) => (
        <section key={placement} aria-label={placement} className="space-y-2">
          <h2 className="font-bold">{placement}</h2>
          <AdSlot placement={placement} />
        </section>
      ))}
      <LazyAdsStart />
    </main>
  );
}
