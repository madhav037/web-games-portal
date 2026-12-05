import type { ReactNode } from 'react';
import { Button } from './button';

export function SectionHeading({
  id,
  seeAllHref,
  action,
  children,
}: {
  id: string;
  seeAllHref?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 id={id} className="text-display-lg">
        {children}
      </h2>
      {seeAllHref ? (
        <Button variant="text" href={seeAllHref}>
          See all
        </Button>
      ) : (
        action
      )}
    </div>
  );
}
