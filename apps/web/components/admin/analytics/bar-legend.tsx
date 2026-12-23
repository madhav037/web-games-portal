import { notMeasuredStripes, outlinedBar, type Tone, todayHatch, toneBar } from './chart-marks';

const swatch = 'inline-block size-3.5 flex-none';

export function BarLegend({
  tone,
  series,
  within,
}: {
  tone: Tone;
  series?: string;
  within?: string;
}) {
  return (
    <p className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-xs font-bold text-soft">
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className={`${swatch} ${toneBar[tone]}`} />
        {series ?? 'Day'}
      </span>
      {within ? (
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className={`${swatch} ${outlinedBar}`} />
          {within}
        </span>
      ) : null}
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className={`${swatch} ${todayHatch}`} />
        Today, so far
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className={`${swatch} ${notMeasuredStripes} border-[1.5px]`} />
        {series ? `${series} not measured` : 'Not measured'}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className={`${swatch} h-0.75 bg-soft`} />
        Zero
      </span>
    </p>
  );
}
