import { swipeFeedOn } from '../../lib/env';
import { swipePath } from '../../lib/swipe-path';
import { AccountSlot } from '../account/account-slot';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { SearchField } from './search-field';
import { TrustLine } from './trust-line';
import { Wordmark } from './wordmark';

export function SiteHeader() {
  const swipeFeed = swipeFeedOn();
  return (
    <header className="page-container flex flex-wrap items-center justify-between gap-x-2 gap-y-1 md:gap-x-6 pt-2 pb-3 md:gap-y-3 md:pt-4 md:pb-3">
      <Wordmark />
      <div className="flex items-center md:order-last md:gap-1">
        {swipeFeed ? (
          <div className="hidden md:block">
            <Button variant="text" href={swipePath} prefetch={false}>
              <Icon name="phone" size={18} />
              Swipe
            </Button>
          </div>
        ) : null}
        <div className="hidden md:block">
          <Button variant="text" href="/library">
            Library
          </Button>
        </div>
        {swipeFeed ? (
          <div className="md:hidden">
            <Button
              variant="icon"
              href={swipePath}
              prefetch={false}
              aria-label="Swipe through games"
            >
              <Icon name="phone" />
            </Button>
          </div>
        ) : null}
        <div className="md:hidden">
          <Button variant="icon" href="/search" aria-label="Search games">
            <Icon name="search" />
          </Button>
        </div>
        <AccountSlot />
      </div>
      <SearchField label="Top bar" className="hidden max-w-140 flex-1 basis-70 md:block" />
      <TrustLine />
    </header>
  );
}
