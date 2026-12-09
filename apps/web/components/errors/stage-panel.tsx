import type { ReactNode } from 'react';

export function StagePanel({
  id,
  title,
  message,
  actions,
  aside,
  children,
}: {
  id: string;
  title: string;
  message: string;
  actions: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="rounded-lg bg-stage px-5 py-7 text-white md:px-11 md:py-11"
    >
      <div className="flex flex-wrap items-center gap-x-10 gap-y-6">
        <div className="min-w-0 flex-[1_1_280px]">
          <h1 id={id} className="text-display-xl break-words">
            {title}
          </h1>
          <p className="mt-2 max-w-[42ch] font-bold md:text-xl">{message}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">{actions}</div>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
