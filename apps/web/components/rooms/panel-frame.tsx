import type { ReactNode } from 'react';

export function PanelFrame({
  title,
  subtitle,
  marker,
  children,
}: {
  title: string;
  subtitle?: string;
  marker?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby="room-panel-title"
      data-panel={marker}
      className="mt-6.5 grid content-start gap-3.5 rounded-lg border-line border-ink bg-panel p-5 lg:mt-0"
    >
      <h2 id="room-panel-title" className="text-display-md">
        {title}
        {subtitle ? (
          <span className="mt-0.5 block font-sans text-sm font-bold text-soft">{subtitle}</span>
        ) : null}
      </h2>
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
