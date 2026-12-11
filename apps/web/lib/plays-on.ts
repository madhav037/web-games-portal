import type { GameDetail } from '@wgp/api-contract';

export function devicesOf({
  playsOnPhone,
  playsOnPc,
}: Pick<GameDetail, 'playsOnPhone' | 'playsOnPc'>): string | null {
  if (playsOnPhone && playsOnPc) return 'Phone and PC';
  if (playsOnPhone) return 'Phone and tablet';
  return playsOnPc ? 'PC only' : null;
}
