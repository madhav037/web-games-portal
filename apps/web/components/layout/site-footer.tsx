import Link from 'next/link';
import { legalPages } from '../../lib/legal';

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
                <Link
                  href={path}
                  className="inline-flex min-h-11 items-center px-2 text-sm font-extrabold text-ink underline underline-offset-3 focus-ring"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
