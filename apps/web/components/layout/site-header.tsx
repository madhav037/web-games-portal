import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { TrustLine } from './trust-line';
import { Wordmark } from './wordmark';

export function SiteHeader() {
  return (
    <header className="px-4 pt-2 pb-3">
      <div className="-mr-2 flex items-center justify-between">
        <Wordmark />
        <Button variant="icon" href="/search" aria-label="Search games">
          <Icon name="search" />
        </Button>
      </div>
      <TrustLine />
    </header>
  );
}
