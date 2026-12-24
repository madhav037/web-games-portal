import type { CSSProperties } from 'react';
import type { AdPlacement } from '../../lib/ad-placements';
import { type AdBreakpoint, adBreakpoints, adSizes, adSpaceNames } from '../../lib/ad-sizes';
import { adSpaceOn, adsenseClient, adUnitId } from '../../lib/ads';

const reservedBox = (placement: AdPlacement, shownAt: readonly AdBreakpoint[]) =>
  Object.fromEntries(
    adBreakpoints.flatMap((breakpoint) => {
      const size = adSizes[placement][breakpoint];
      return size === 'none' || !shownAt.includes(breakpoint)
        ? [[`--ad-d-${breakpoint}`, 'none']]
        : [
            [`--ad-d-${breakpoint}`, 'flex'],
            [`--ad-w-${breakpoint}`, `${size.width}px`],
            [`--ad-h-${breakpoint}`, `${size.height}px`],
          ];
    }),
  ) as CSSProperties;

const perBreakpoint =
  '[--ad-d:var(--ad-d-phone)] [--ad-w:var(--ad-w-phone)] [--ad-h:var(--ad-h-phone)] md:[--ad-d:var(--ad-d-md)] md:[--ad-w:var(--ad-w-md)] md:[--ad-h:var(--ad-h-md)] lg:[--ad-d:var(--ad-d-lg)] lg:[--ad-w:var(--ad-w-lg)] lg:[--ad-h:var(--ad-h-lg)] xl:[--ad-d:var(--ad-d-xl)] xl:[--ad-w:var(--ad-w-xl)] xl:[--ad-h:var(--ad-h-xl)]';

const unfilled =
  'data-[ad-status=unfilled]:grid data-[ad-status=unfilled]:place-items-center data-[ad-status=unfilled]:inset-ring-(length:--border-width-line) data-[ad-status=unfilled]:inset-ring-skeleton data-[ad-status=unfilled]:after:content-["Ad"]';

export function AdSlot({
  placement,
  shownAt = adBreakpoints,
  className = '',
  label = adSpaceNames[placement],
}: {
  placement: AdPlacement;
  shownAt?: readonly AdBreakpoint[];
  className?: string;
  label?: string;
}) {
  if (!adSpaceOn(placement)) return null;
  return (
    <aside
      aria-label={label}
      style={reservedBox(placement, shownAt)}
      className={`hidden flex-col gap-2.5 rounded-lg border-line border-ink bg-panel px-2 pt-2.5 pb-3.5 text-xs font-bold text-soft [html[data-ads-allowed]_&]:[display:var(--ad-d)] ${perBreakpoint} ${className}`}
    >
      <p className="flex items-center gap-2">
        <span className="rounded-sm bg-bar px-2 py-px text-white">Ad</span>Ads help keep every game
        free
      </p>
      <ins
        className={`adsbygoogle block h-(--ad-h) w-(--ad-w) self-center bg-panel ${unfilled}`}
        data-ad-client={adsenseClient}
        data-ad-slot={adUnitId(placement)}
      />
    </aside>
  );
}
