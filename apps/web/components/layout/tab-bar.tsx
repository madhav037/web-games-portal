import { Icon, type IconName } from '../ui/icon';
import { TabLink } from './tab-link';

export const tabs: { href: string; label: string; icon: IconName }[] = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/browse', label: 'Browse', icon: 'browse' },
  { href: '/search', label: 'Search', icon: 'search' },
  { href: '/library', label: 'Library', icon: 'library' },
];

export function TabBar() {
  return (
    <>
      <div aria-hidden="true" className="h-26 md:hidden" />
      <nav
        aria-label="Main"
        className="fixed inset-x-3 bottom-3 z-10 rounded-lg bg-bar p-1.5 text-white shadow-float md:hidden"
      >
        <ul className="grid grid-cols-4 gap-1">
          {tabs.map(({ href, label, icon }) => (
            <li key={href}>
              <TabLink href={href}>
                <Icon name={icon} size={22} />
                {label}
              </TabLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
