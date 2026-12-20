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
      data-sheet={surface?.inDrawer || undefined}
      className={`group/panel bg-panel ${
        surface?.inDrawer
          ? 'flex h-full flex-col gap-2.5 rounded-t-lg border-t-line border-ink px-4 pt-3 pb-[max(--spacing(3),env(safe-area-inset-bottom))] shadow-float'
          : 'mt-6.5 grid content-start gap-3.5 rounded-lg border-line border-ink p-5 lg:mt-0'
      }`}
    >
      <div className="flex items-start justify-between gap-2 in-data-sheet:[@container(max-height:15rem)]:group-has-[input:focus]/panel:hidden">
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
      <div
        className={
          surface?.inDrawer
            ? '-m-1.5 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-1.5'
            : 'contents'
        }
      >
        {children}
      </div>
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
