import type { ReactNode } from 'react';

export function Rail({ children }: { children: ReactNode }) {
  return (
    <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 py-1 no-scrollbar md:mx-0 md:px-0">
      {children}
    </ul>
  );
}
