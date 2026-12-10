import type { ReactNode } from 'react';

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <div className={`grid gap-3.5 rounded-lg border-line border-ink bg-panel p-5 ${className}`}>
      {children}
    </div>
  );
}
