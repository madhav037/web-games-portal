export const voiceBarSlot = 'room-voice-bar';

const onBar =
  'inline-flex min-h-11 flex-none items-center justify-center gap-2 rounded-full border-line border-white px-5 font-display text-base font-bold whitespace-nowrap motion-press motion-safe:hover:-translate-y-0.5 disabled:opacity-60';

export const barButtonClassName = `${onBar} bg-white text-on-brand`;

export const barToggleClassName = `${onBar} text-white aria-pressed:bg-white aria-pressed:text-on-brand`;

export const barIconClassName =
  'grid size-11 flex-none place-items-center rounded-full text-white motion-press';

export const barTextClassName =
  'inline-flex min-h-11 items-center gap-2 rounded-full px-2.5 text-sm font-bold text-white';

export function Face({
  name,
  me = false,
  size = 'tile',
  look,
}: {
  name: string;
  me?: boolean;
  size?: 'tile' | 'stack';
  look?: 'connecting' | 'talking';
}) {
  return (
    <span
      aria-hidden="true"
      className={`grid flex-none place-items-center rounded-full font-display font-bold ${me ? 'sun-surface' : 'bg-skeleton text-ink'} ${size === 'stack' ? '-mr-1.5 size-7 border-2 border-bar text-sm' : 'size-9'} ${look === 'connecting' ? 'opacity-60' : ''} ${look === 'talking' ? 'ring-3 ring-safe ring-offset-2 ring-offset-bar' : ''}`}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}
