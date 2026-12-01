import {
  ArrowLeft,
  Car,
  Check,
  ChefHat,
  Clock,
  Compass,
  Crosshair,
  Dice5,
  Factory,
  Flag,
  Gamepad2,
  House,
  LayoutGrid,
  Mountain,
  MousePointerClick,
  PawPrint,
  Play,
  Puzzle,
  Search,
  Shirt,
  Trophy,
  Type,
  Users,
  Zap,
} from 'lucide-react';

const glyphs = {
  home: House,
  browse: LayoutGrid,
  search: Search,
  recent: Clock,
  back: ArrowLeft,
  check: Check,
  play: Play,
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

export type IconName = keyof typeof glyphs;

export const iconNames = Object.keys(glyphs);

type IconProps = {
  name: IconName;
  size?: 16 | 18 | 20 | 22 | 24;
  label?: string;
  className?: string;
};

export function Icon({ name, size = 24, label, className }: IconProps) {
  const Glyph = glyphs[name];
  return (
    <Glyph
      size={size}
      strokeWidth={name === 'back' ? 2.75 : 2.5}
      aria-label={label}
      role={label ? 'img' : undefined}
      className={className}
    />
  );
}
