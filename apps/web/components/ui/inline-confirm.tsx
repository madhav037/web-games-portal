import type { ReactNode } from 'react';
import { Button } from './button';

export function InlineConfirm({
  label,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
  children,
}: {
  label: string;
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid gap-2 rounded-md bg-skeleton p-3 text-sm font-bold"
    >
      <p>{children}</p>
      <span className="flex flex-wrap gap-2">
        <Button variant="ink" size="sm" disabled={busy} onClick={onConfirm}>
          {confirmLabel}
        </Button>
        <Button variant="outline" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </span>
    </div>
  );
}
