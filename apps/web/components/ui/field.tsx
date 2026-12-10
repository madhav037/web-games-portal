import type { ReactNode } from 'react';

export const fieldClassName =
  'min-h-13 w-full rounded-md border-line border-ink bg-panel px-4 text-lg font-bold text-ink placeholder:text-soft';

export function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-extrabold">
        {label}
      </label>
      {children}
    </div>
  );
}
