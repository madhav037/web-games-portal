import type { ReactNode } from 'react';
import { Icon } from '../ui/icon';

export type ActionIcons = Record<
  | 'like'
  | 'dislike'
  | 'close'
  | 'heart'
  | 'share'
  | 'shared'
  | 'report'
  | 'reason'
  | 'done'
  | 'thanks',
  ReactNode
>;

export const actionIcons: ActionIcons = {
  like: <Icon name="like" size={20} className="in-aria-pressed:fill-current" />,
  dislike: <Icon name="dislike" size={20} className="in-aria-pressed:fill-current" />,
  close: <Icon name="close" size={20} className="text-white" />,
  heart: (
    <Icon
      name="heart"
      size={20}
      className="in-aria-pressed:fill-tomato in-aria-pressed:text-tomato"
    />
  ),
  share: <Icon name="share" size={20} />,
  shared: <Icon name="check" size={20} />,
  report: <Icon name="report" size={20} />,
  reason: <Icon name="chevron" size={20} className="shrink-0 -rotate-90" />,
  done: <Icon name="check" size={20} className="shrink-0 text-safe" />,
  thanks: <Icon name="check" size={24} className="shrink-0 text-safe" />,
};
