import type { ReactNode } from 'react';

export function EmptyState({
  title,
  titleAs: Title = 'p',
  action,
  children,
}: {
  title: string;
  titleAs?: 'h1' | 'p';
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="rounded-lg bg-panel px-6 py-12 text-center">
      <Title className="display-title">{title}</Title>
      <p className="mt-2 text-soft">{children}</p>
      {action ? <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div> : null}
    </div>
  );
}
