export type Tone = 'sun' | 'cobalt' | 'safe' | 'tomato';

export const toneBand: Record<Tone, string> = {
  sun: 'bg-sun text-on-brand',
  cobalt: 'bg-cobalt text-white',
  safe: 'bg-safe text-on-brand',
  tomato: 'bg-tomato text-on-brand',
};

export const toneEdge: Record<Tone, string> = {
  sun: 'border-l-10 border-l-sun',
  cobalt: 'border-l-10 border-l-cobalt',
  safe: 'border-l-10 border-l-safe',
  tomato: 'border-l-10 border-l-tomato',
};

export const toneBar: Record<Tone, string> = {
  sun: 'bg-sun outline-2 -outline-offset-2 outline-ink',
  cobalt: 'bg-cobalt outline-2 -outline-offset-2 outline-ink',
  safe: 'bg-safe outline-2 -outline-offset-2 outline-ink',
  tomato: 'bg-tomato outline-2 -outline-offset-2 outline-ink',
};

export const todayHatch =
  'bg-[repeating-linear-gradient(135deg,var(--color-ink)_0_2px,var(--color-panel)_2px_5px)] outline-2 -outline-offset-2 outline-ink';

export const notMeasuredStripes =
  'bg-[repeating-linear-gradient(45deg,var(--color-skeleton)_0_4px,transparent_4px_9px)] border-2 border-dashed border-soft';

export const soFarTag =
  'rounded-full border-2 border-ink bg-panel px-1.5 py-0.5 text-xs leading-none font-extrabold whitespace-nowrap text-ink';

export const outlinedBar = 'bg-panel outline-2 -outline-offset-2 outline-ink';
