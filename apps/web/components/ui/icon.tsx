import {
  ArrowLeft,
  Check,
  ChevronDown,
  ExternalLink,
  Flag,
  Heart,
  House,
  LayoutGrid,
  Library,
  LogOut,
  Mail,
  Maximize,
  Minimize,
  MonitorSmartphone,
  Play,
  Search,
  Share2,
  Shuffle,
  Smartphone,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { Glyph, type GlyphProps } from './glyph';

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
  friends: Users,
  unfriend: UserMinus,
};

export type IconName = keyof typeof glyphs;

export function Icon({ name, ...props }: GlyphProps & { name: IconName }) {
  return <Glyph shape={glyphs[name]} strokeWidth={name === 'back' ? 2.75 : 2.5} {...props} />;
}
