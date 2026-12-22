import { notMeasuredStripes, todayHatch } from './chart-marks';

const swatch = 'inline-block size-3.5 flex-none';

export function BarLegend() {
  return (
    <p className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-xs font-bold text-soft">
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className={`${swatch} bg-ink`} />
        Day
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className={`${swatch} ${todayHatch}`} />
        Today, so far
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className={`${swatch} ${notMeasuredStripes} border-[1.5px]`} />
        Not measured
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className={`${swatch} h-0.75 bg-soft`} />
        Zero
      </span>
    </p>
  );
}
