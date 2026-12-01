import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { SearchField } from './search-field';
import { TrustLine } from './trust-line';
import { Wordmark } from './wordmark';

export function SiteHeader() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 pt-2 pb-3 md:gap-y-3.5 md:px-[4vw] md:pt-4.5 md:pb-3.5">
      <Wordmark />
      <div className="-mr-2 md:hidden">
        <Button variant="icon" href="/search" aria-label="Search games">
          <Icon name="search" />
        </Button>
      </div>
      <SearchField />
      <TrustLine />
    </header>
  );
}
