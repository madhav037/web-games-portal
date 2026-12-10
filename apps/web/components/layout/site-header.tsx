import { AccountSlot } from '../account/account-slot';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { SearchField } from './search-field';
import { TrustLine } from './trust-line';
import { Wordmark } from './wordmark';

export function SiteHeader() {
  return (
    <header className="page-container flex flex-wrap items-center justify-between gap-x-6 gap-y-1 pt-2 pb-3 md:gap-y-3 md:pt-4 md:pb-3">
      <Wordmark />
      <div className="flex items-center gap-1 md:order-last">
        <div className="hidden md:block">
          <Button variant="text" href="/library">
            Library
          </Button>
        </div>
        <div className="md:hidden">
          <Button variant="icon" href="/search" aria-label="Search games">
            <Icon name="search" />
          </Button>
        </div>
        <AccountSlot />
      </div>
      <SearchField className="hidden max-w-140 flex-1 basis-70 md:block" />
      <TrustLine />
    </header>
  );
}
