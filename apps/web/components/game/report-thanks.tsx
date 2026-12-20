'use client';

import type { ReportReasonKey, SimilarGame } from '@wgp/api-contract';
import { type ReactNode, useEffect, useRef } from 'react';
import { LazyQuickPicks } from './lazy-quick-picks';

export function Thanks({
  reason,
  picks,
  icon,
}: {
  reason: ReportReasonKey;
  picks: SimilarGame[];
  icon: ReactNode;
}) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => card.current?.focus(), []);
  const offerPicks = reason === 'not-loading' && picks.length > 0;
  return (
    <div
      ref={card}
      role="status"
      data-thanks
      tabIndex={-1}
      className="mt-1 max-w-[520px] rounded-lg border-line border-ink bg-panel p-4 focus:outline-none focus-visible:focus-ring"
    >
      <div className="flex items-start gap-2.5">
        {icon}
        <div>
          <h2 className="text-display-sm">
            {offerPicks ? 'Thanks, we’ll check this game' : 'Thanks for telling us'}
          </h2>
          <p className="mt-1.5 font-bold text-soft">
            {offerPicks ? 'Play one of these meanwhile:' : 'We’ll take a look at this game.'}
          </p>
        </div>
      </div>
      {offerPicks ? (
        <div className="mt-3">
          <LazyQuickPicks picks={picks} framed />
        </div>
      ) : null}
    </div>
  );
}
