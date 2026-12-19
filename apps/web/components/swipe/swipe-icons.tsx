import { ChevronsUp, RotateCcw } from 'lucide-react';
import { actionIcons } from '../game/action-icons';
import { Glyph } from '../ui/glyph';
import { Icon } from '../ui/icon';
import type { SwipeIcons } from './swipe-feed';

export const swipeIcons: SwipeIcons = {
  play: <Icon name="play" size={18} className="fill-current" />,
  next: <Icon name="chevron" size={20} />,
  previous: <Icon name="chevron" size={20} className="rotate-180" />,
  menu: <Glyph shape={ChevronsUp} size={18} strokeWidth={3} className="relative text-white" />,
  browse: <Icon name="browse" size={20} />,
  homeChoice: <Icon name="home" size={20} />,
  again: <Glyph shape={RotateCcw} size={20} />,
  ...actionIcons,
};
