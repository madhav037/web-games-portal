import { type Tone, toneBand } from './chart-marks';

export function BandHeading({
  id,
  tone,
  title,
  note,
}: {
  id: string;
  tone: Tone;
  title: string;
  note?: string;
}) {
  return (
    <div
      className={`-mx-5 -mt-5 grid gap-1 rounded-t-[calc(var(--radius-lg)-var(--border-width-line))] border-b-line border-ink px-5 py-3 ${toneBand[tone]}`}
    >
      <h2 id={id} className="text-display-sm">
        {title}
      </h2>
      {note ? <p className="text-sm font-bold">{note}</p> : null}
    </div>
  );
}
