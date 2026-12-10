import type { ReactNode } from 'react';

export function SectionSubline({ children }: { children: ReactNode }) {
  return (
    <p className="mt-1 mb-3 text-sm font-bold text-soft md:mt-1.5 md:mb-4 md:text-base">
      {children}
    </p>
  );
}
