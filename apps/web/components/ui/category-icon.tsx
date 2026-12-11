import {
  Car,
  ChefHat,
  Compass,
  Crosshair,
  Dice5,
  Factory,
  Flag,
  Gamepad2,
  Mountain,
  MousePointerClick,
  PawPrint,
  Puzzle,
  Shirt,
  Trophy,
  Type,
  Users,
  Zap,
} from 'lucide-react';
import { Glyph, type GlyphProps } from './glyph';

const glyphs = {
  puzzle: Puzzle,
  arcade: Gamepad2,
  action: Zap,
  simulation: Factory,
  platformer: Mountain,
  adventure: Compass,
  racing: Car,
  shooting: Crosshair,
  idle: MousePointerClick,
  friends: Users,
  strategy: Flag,
  animals: PawPrint,
  board: Dice5,
  sports: Trophy,
  dressup: Shirt,
  word: Type,
  cooking: ChefHat,
};

export type CategoryIconName = keyof typeof glyphs;

export const categoryIconNames = Object.keys(glyphs);

export function CategoryIcon({ name, ...props }: GlyphProps & { name: CategoryIconName }) {
  return <Glyph shape={glyphs[name]} {...props} />;
}
