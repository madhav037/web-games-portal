import type { ReactNode } from 'react';

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg bg-panel px-6 py-12 text-center">
      <p className="font-display text-display-sm font-bold">{title}</p>
      <p className="mt-2 text-soft">{children}</p>
    </div>
  );
}
