import { type MouseEvent, type ReactNode, useEffect, useRef } from 'react';
import { Button } from './button';
import { Icon } from './icon';

export function closeSheet(event: MouseEvent<HTMLElement>): void {
  event.currentTarget.closest('dialog')?.close();
}

export function Sheet({
  titleId,
  title,
  onClose,
  role,
  children,
}: {
  titleId: string;
  role?: 'alertdialog';
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      role={role}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
      className="m-0 mt-auto w-full max-w-none rounded-t-xl bg-ground p-0 text-ink shadow-float backdrop:bg-stage/50 motion-safe:animate-sheet-up md:m-auto md:w-[min(620px,calc(100%-32px))] md:rounded-xl"
    >
      <div className="px-4 pt-2.5 pb-5 md:px-6 md:pt-5 md:pb-6">
        <span
          aria-hidden="true"
          className="mx-auto mb-2.5 block h-1.5 w-11 rounded-full bg-skeleton md:hidden"
        />
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-display-md md:text-display-lg">
            {title}
          </h2>
          <Button variant="icon" aria-label="Close" onClick={closeSheet}>
            <Icon name="close" size={22} />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
