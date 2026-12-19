'use client';

import type { ReactNode } from 'react';
import { useChatSurface } from './chat-surface';

export function PanelFrame({
  title,
  subtitle,
  marker,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  marker?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const surface = useChatSurface();
  return (
    <section
      aria-labelledby="room-panel-title"
      data-panel={marker}
      className={`grid content-start gap-3.5 bg-panel p-5 ${
        surface?.inDrawer
          ? 'h-full overflow-y-auto rounded-t-lg border-t-line border-ink shadow-float'
          : 'mt-6.5 rounded-lg border-line border-ink lg:mt-0'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 id="room-panel-title" className="text-display-md">
          {title}
          {subtitle ? (
            <span className="mt-0.5 block font-sans text-sm font-bold text-soft">{subtitle}</span>
          ) : null}
        </h2>
        {action || surface?.closeControl ? (
          <div className="flex shrink-0 items-start gap-2">
            {action}
            {surface?.closeControl}
          </div>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export function OpeningRoom({ marker }: { marker?: string }) {
  return (
    <PanelFrame title="Room chat" marker={marker}>
      <p role="status" className="text-soft">
        Opening the room…
      </p>
    </PanelFrame>
  );
}
