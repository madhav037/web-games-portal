'use client';

import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="page-container py-6">
      <EmptyState
        titleAs="h1"
        title="Something went wrong"
        action={
          <>
            <Button variant="ink" onClick={retry}>
              Try again
            </Button>
            <Button variant="outline" href="/">
              Back to games
            </Button>
          </>
        }
      >
        This page did not load. Try again in a moment.
      </EmptyState>
    </main>
  );
}
