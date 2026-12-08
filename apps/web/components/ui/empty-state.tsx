import type { ReactNode } from 'react';

export function EmptyState({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="rounded-lg bg-panel px-6 py-12 text-center">
      <p className="display-title">{title}</p>
      <p className="mt-2 text-soft">{children}</p>
      {action ? <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div> : null}
    </div>
  );
}
