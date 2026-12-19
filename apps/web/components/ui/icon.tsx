import {
  ArrowLeft,
  Car,
  Check,
  ChevronDown,
  ChefHat,
  Compass,
  Crown,
  Crosshair,
  Dice5,
  ExternalLink,
  Factory,
  Flag,
  Gamepad2,
  Heart,
  House,
  LayoutGrid,
  Library,
  LogOut,
  Mail,
  Maximize,
  Minimize,
  MonitorSmartphone,
  Mountain,
  MousePointerClick,
  PawPrint,
  Play,
  Puzzle,
  Search,
  Share2,
  Shuffle,
  Shirt,
  Trash2,
  Smartphone,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  Type,
  Users,
  X,
  Zap,
} from 'lucide-react';

const glyphs = {
  home: House,
  browse: LayoutGrid,
  search: Search,
  library: Library,
  heart: Heart,
  back: ArrowLeft,
  check: Check,
  chevron: ChevronDown,
  play: Play,
  fullscreen: Maximize,
  exitFullscreen: Minimize,
  share: Share2,
  report: Flag,
  surprise: Shuffle,
  close: X,
  signOut: LogOut,
  devices: MonitorSmartphone,
  trash: Trash2,
  mail: Mail,
  newTab: ExternalLink,
  like: ThumbsUp,
  dislike: ThumbsDown,
  phone: Smartphone,
  star: Star,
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
  crown: Crown,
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
  className?: string;
};

export function Icon({ name, size = 24, className }: IconProps) {
  const Glyph = glyphs[name];
  return <Glyph size={size} strokeWidth={name === 'back' ? 2.75 : 2.5} className={className} />;
}
