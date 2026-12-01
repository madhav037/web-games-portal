import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';

export default function NotFound() {
  return (
    <main className="page-container py-6">
      <h1 className="sr-only">Page not found</h1>
      <EmptyState
        title="This page is not in the arcade"
        action={
          <Button variant="ink" href="/">
            Back to games
          </Button>
        }
      >
        The page you asked for does not exist yet.
      </EmptyState>
    </main>
  );
}
