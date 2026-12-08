import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ErrorCase } from '../../../components/prototype-error-pages/error-variants';
import {
  NotFoundA,
  NotFoundB,
  NotFoundC,
} from '../../../components/prototype-error-pages/not-found-variants';
import { loadPrototypeData } from '../../../components/prototype-error-pages/prototype-data';
import { PrototypeSwitcher } from '../../../components/prototype-error-pages/prototype-switcher';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Prototype: error pages', robots: { index: false } };

type Props = { searchParams: Promise<{ case?: string; variant?: string; path?: string }> };

const notFoundVariants = { A: NotFoundA, B: NotFoundB, C: NotFoundC };

function variantOf(raw: string | undefined): 'A' | 'B' | 'C' {
  return raw === 'B' || raw === 'C' ? raw : 'A';
}

export default async function ErrorPagesPrototype({ searchParams }: Props) {
  if (process.env.NODE_ENV === 'production') notFound();
  const params = await searchParams;
  const variant = variantOf(params.variant);
  if (params.case === '500') {
    return (
      <>
        <ErrorCase variant={variant} />
        <PrototypeSwitcher />
      </>
    );
  }
  const Variant = notFoundVariants[variant];
  const data = await loadPrototypeData(params.path ?? '/games/robot-battle-3d');
  return (
    <>
      <Variant data={data} now={Date.now()} />
      <PrototypeSwitcher />
    </>
  );
}
