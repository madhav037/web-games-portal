import type { ReactNode } from 'react';
import { Wordmark } from '../layout/wordmark';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

export function GameTopBar({
  title,
  heading = false,
  children,
}: {
  title: string;
  heading?: boolean;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center gap-x-2.5 gap-y-2 py-2 md:py-3.5">
      <Button variant="icon" tone="sun" href="/" aria-label="Back to games">
        <Icon name="back" size={22} />
      </Button>
      <div className={heading ? 'hidden md:block' : 'flex-1'}>
        <Wordmark />
      </div>
      {heading ? (
        <h1 className="min-w-0 flex-1 truncate py-1 text-display-sm md:order-last md:basis-full md:overflow-visible md:py-0 md:text-display-xl md:whitespace-normal">
          {title}
        </h1>
      ) : null}
      {children ? <div className="flex items-center gap-1 md:gap-2.5">{children}</div> : null}
    </header>
  );
}
