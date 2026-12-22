import { Button } from '../ui/button';
import { Card } from '../ui/card';

export function AdminSkeleton() {
  return (
    <div aria-busy="true" className="h-40 rounded-lg bg-skeleton motion-safe:animate-skeleton">
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function Retry({
  onRetry,
  titleAs: Title = 'h1',
}: {
  onRetry: () => void;
  titleAs?: 'h1' | 'h2';
}) {
  return (
    <Card>
      <Title className="text-display-md">Couldn't reach the server</Title>
      <p className="text-soft">Check your connection, then try again.</p>
      <div>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </Card>
  );
}

export function ErrorLine({ id, children }: { id?: string; children: string }) {
  return (
    <p id={id} role="alert" className="text-sm font-bold">
      {children}
    </p>
  );
}
