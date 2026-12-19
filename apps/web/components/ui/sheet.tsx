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
  band,
  children,
}: {
  titleId: string;
  role?: 'alertdialog';
  title: ReactNode;
  onClose: () => void;
  band?: ReactNode;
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
      {band ? (
        <div className="relative rounded-t-xl bg-tomato px-14 pt-2.5 pb-5 text-center text-on-brand md:pt-5">
          <SheetHandle />
          <div className="absolute top-2.5 right-2.5 md:top-4 md:right-4">
            <SheetClose tone="sun" />
          </div>
          {band}
          <h2 id={titleId} className="text-display-md">
            {title}
          </h2>
        </div>
      ) : null}
      <div className={`px-4 pb-5 md:px-6 md:pb-6 ${band ? 'pt-4' : 'pt-2.5 md:pt-5'}`}>
        {band ? null : (
          <>
            <SheetHandle />
            <div className="flex items-center justify-between gap-3">
              <h2 id={titleId} className="text-display-md md:text-display-lg">
                {title}
              </h2>
              <SheetClose />
            </div>
          </>
        )}
        {children}
      </div>
    </dialog>
  );
}

function SheetHandle() {
  return (
    <span
      aria-hidden="true"
      className="mx-auto mb-2.5 block h-1.5 w-11 rounded-full bg-skeleton md:hidden"
    />
  );
}

function SheetClose({ tone }: { tone?: 'sun' }) {
  return (
    <Button variant="icon" tone={tone} aria-label="Close" onClick={closeSheet}>
      <Icon name="close" size={22} />
    </Button>
  );
}
