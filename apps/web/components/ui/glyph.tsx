import type { LucideIcon } from 'lucide-react';

export type GlyphProps = { size?: 16 | 18 | 20 | 22 | 24; className?: string };

export function Glyph({
  shape: Shape,
  size = 24,
  strokeWidth = 2.5,
  className,
}: GlyphProps & { shape: LucideIcon; strokeWidth?: number }) {
  return <Shape size={size} strokeWidth={strokeWidth} className={className} />;
}
