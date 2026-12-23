import type { CSSProperties } from 'react';
import type { AdPlacement } from '../../lib/ad-placements';
import { adBreakpoints, adSizes, adSpaceNames } from '../../lib/ad-sizes';
import { adsenseClient, adUnitId } from '../../lib/ads';

const reservedBox = (placement: AdPlacement) =>
  Object.fromEntries(
    adBreakpoints.flatMap((breakpoint) => {
      const size = adSizes[placement][breakpoint];
      return size === 'none'
        ? [[`--ad-d-${breakpoint}`, 'none']]
        : [
            [`--ad-d-${breakpoint}`, 'block'],
            [`--ad-w-${breakpoint}`, `${size.width}px`],
            [`--ad-h-${breakpoint}`, `${size.height}px`],
          ];
    }),
  ) as CSSProperties;

const perBreakpoint =
  '[--ad-d:var(--ad-d-phone)] [--ad-w:var(--ad-w-phone)] [--ad-h:var(--ad-h-phone)] md:[--ad-d:var(--ad-d-md)] md:[--ad-w:var(--ad-w-md)] md:[--ad-h:var(--ad-h-md)] lg:[--ad-d:var(--ad-d-lg)] lg:[--ad-w:var(--ad-w-lg)] lg:[--ad-h:var(--ad-h-lg)] xl:[--ad-d:var(--ad-d-xl)] xl:[--ad-w:var(--ad-w-xl)] xl:[--ad-h:var(--ad-h-xl)]';

export function AdSlot({ placement }: { placement: AdPlacement }) {
  const slot = adUnitId(placement);
  if (!adsenseClient || !slot) return null;
  return (
    <aside
      aria-label={adSpaceNames[placement]}
      style={reservedBox(placement)}
      className={`hidden w-fit space-y-1 text-xs font-bold text-soft [html[data-ads-allowed]_&]:[display:var(--ad-d)] ${perBreakpoint}`}
    >
      <p>Ad</p>
      <ins
        className="adsbygoogle h-(--ad-h) w-(--ad-w) [display:var(--ad-d)] data-[ad-status=unfilled]:bg-skeleton"
        data-ad-client={adsenseClient}
        data-ad-slot={slot}
      />
    </aside>
  );
}
