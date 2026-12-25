import Link from 'next/link';
import { adsSwitchedOn, askForConsent } from '../../lib/consent';
import { legalPages } from '../../lib/legal';
import { CookieSettingsButton } from '../consent/cookie-settings';

const legalLinkClass =
  'inline-flex min-h-11 items-center px-2 text-sm font-extrabold text-ink underline underline-offset-3';

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t-line border-ink">
      <div className="page-container pt-6 pb-4">
        <p className="display-title">Every game here is family-safe.</p>
        <p className="mt-1 text-sm text-soft">
          We hide horror, gambling and games built on other companies&apos; characters.
        </p>
        <nav aria-label="Legal">
          <ul className="mt-2 -ml-2 flex flex-wrap">
            {legalPages.map(({ path, label }) => (
              <li key={path}>
                <Link href={path} className={legalLinkClass}>
                  {label}
                </Link>
              </li>
            ))}
            {askForConsent && (
              <li>
                <CookieSettingsButton className={legalLinkClass} />
              </li>
            )}
            {adsSwitchedOn && (
              <li>
                <CookieSettingsButton className={`${legalLinkClass} text-left`} optOutOfAds />
              </li>
            )}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
