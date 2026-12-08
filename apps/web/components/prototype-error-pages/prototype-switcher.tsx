'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

const variantNames: Record<string, string> = {
  A: 'Shelf',
  B: 'Band',
  C: 'Find it',
};

const cases = [
  { label: '404', href: '/prototype/error-pages?case=404' },
  { label: 'Game 404', href: '/game/prototype-not-found?case=game' },
  { label: '500', href: '/prototype/error-pages?case=500' },
];

export function PrototypeSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const keys = Object.keys(variantNames);
  const current = params.get('variant') ?? 'A';
  const index = keys.indexOf(current);

  const go = (step: number) => {
    const next = new URLSearchParams(params);
    next.set('variant', keys[(index + step + keys.length) % keys.length] ?? 'A');
    router.replace(`${pathname}?${next}`);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea, [contenteditable]')) return;
      if (event.key === 'ArrowLeft') go(-1);
      if (event.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (params.has('shot')) return null;
  return (
    <div className="fixed bottom-28 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-bar p-1.5 text-sm font-bold text-white shadow-float md:bottom-6">
      <button
        type="button"
        onClick={() => go(-1)}
        className="size-9 rounded-full"
        aria-label="Previous variant"
      >
        ←
      </button>
      <span className="px-2 whitespace-nowrap">
        {current} ({variantNames[current]})
      </span>
      <button
        type="button"
        onClick={() => go(1)}
        className="size-9 rounded-full"
        aria-label="Next variant"
      >
        →
      </button>
      {cases.map(({ label, href }) => (
        <a
          key={label}
          href={`${href}&variant=${current}`}
          className="rounded-full px-2.5 py-2 whitespace-nowrap text-sun"
        >
          {label}
        </a>
      ))}
    </div>
  );
}
