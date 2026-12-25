import { type ReactNode, useEffect, useEffectEvent, useRef } from 'react';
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
  const cancelOnEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && !busy) onCancel();
  });

  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement;
    box.current?.scrollIntoView({ block: 'nearest' });
    return () => {
      if (document.activeElement !== document.body) return;
      if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) {
        opener.focus();
        return;
      }
      const main = document.querySelector('main');
      main?.setAttribute('tabindex', '-1');
      main?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    document.addEventListener('keydown', cancelOnEscape);
    return () => document.removeEventListener('keydown', cancelOnEscape);
  }, []);

  return (
    <div
      ref={box}
      role="group"
      data-confirm
      aria-label={label}
      className="grid grid-cols-1 gap-2 scroll-mb-28 rounded-md bg-skeleton p-3 text-sm font-bold wrap-anywhere"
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
