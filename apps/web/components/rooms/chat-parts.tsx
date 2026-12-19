import { Clock, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

export const bubbleClassName = (mine: boolean): string =>
  mine
    ? 'rounded-md rounded-tr-sm px-3 py-1.5 wrap-anywhere sun-surface'
    : 'rounded-md rounded-tl-sm border-line border-skeleton bg-ground px-3 py-1.5 wrap-anywhere';

export function ChatNotice({ tone, children }: { tone: 'refused' | 'slow'; children: ReactNode }) {
  return (
    <p
      role={tone === 'slow' ? 'status' : 'alert'}
      className={`flex items-start gap-2 rounded-md border-l-heavy bg-ground px-3 py-2 text-sm font-bold ${tone === 'slow' ? 'border-sun' : 'border-tomato'}`}
    >
      {tone === 'slow' ? (
        <Clock size={18} aria-hidden="true" className="mt-0.5 flex-none" />
      ) : (
        <TriangleAlert size={18} aria-hidden="true" className="mt-0.5 flex-none" />
      )}
      <span>{children}</span>
    </p>
  );
}
