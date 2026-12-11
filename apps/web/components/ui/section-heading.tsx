import type { ReactNode } from 'react';

export function SectionHeading({
  id,
  action,
  children,
}: {
  id: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4">
      <h2 id={id} className="text-display-lg">
        {children}
      </h2>
      {action}
    </div>
  );
}
