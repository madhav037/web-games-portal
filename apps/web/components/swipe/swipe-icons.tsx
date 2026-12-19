import { RotateCcw } from 'lucide-react';
import { actionIcons } from '../game/action-icons';
import { Glyph } from '../ui/glyph';
import { Icon } from '../ui/icon';
import type { SwipeIcons } from './swipe-feed';

export const swipeIcons: SwipeIcons = {
  back: <Icon name="back" size={22} />,
  home: <Icon name="home" size={22} className="text-white" />,
  play: <Icon name="play" size={24} className="fill-current" />,
  next: <Icon name="chevron" size={20} />,
  previous: <Icon name="chevron" size={20} className="rotate-180" />,
  swipe: <Icon name="phone" size={20} className="shrink-0" />,
  browse: <Icon name="browse" size={20} />,
  homeChoice: <Icon name="home" size={20} />,
  again: <Glyph shape={RotateCcw} size={20} />,
  ...actionIcons,
};
