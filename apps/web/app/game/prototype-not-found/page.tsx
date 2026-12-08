import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  GameNotFoundA,
  GameNotFoundB,
  GameNotFoundC,
} from '../../../components/prototype-error-pages/not-found-variants';
import { loadPrototypeData } from '../../../components/prototype-error-pages/prototype-data';
import { PrototypeSwitcher } from '../../../components/prototype-error-pages/prototype-switcher';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Prototype: game not found', robots: { index: false } };

type Props = { searchParams: Promise<{ variant?: string; slug?: string }> };

const variants = { A: GameNotFoundA, B: GameNotFoundB, C: GameNotFoundC };

export default async function GameNotFoundPrototype({ searchParams }: Props) {
  if (process.env.NODE_ENV === 'production') notFound();
  const params = await searchParams;
  const Variant = variants[params.variant === 'B' || params.variant === 'C' ? params.variant : 'A'];
  const data = await loadPrototypeData(params.slug ?? 'robot-battle-3d');
  return (
    <>
      <Variant data={data} />
      <PrototypeSwitcher />
    </>
  );
}
