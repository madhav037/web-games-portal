import { contactEmail } from '../../lib/legal';
import { Icon } from '../ui/icon';
import { TextLink } from './text-link';

const settingUp = 'Our contact address is being set up.';

export function ContactAddress() {
  const email = contactEmail();
  return email ? <TextLink href={`mailto:${email}`}>{email}</TextLink> : <>{settingUp}</>;
}

export function LargeContactAddress() {
  const email = contactEmail();
  return email ? (
    <a
      href={`mailto:${email}`}
      className="inline-flex min-h-14 items-center gap-3 font-display text-display-lg font-bold text-ink underline decoration-3 underline-offset-6 [overflow-wrap:anywhere]"
    >
      <Icon name="mail" className="flex-none" />
      <span className="min-w-0">{email}</span>
    </a>
  ) : (
    <p className="flex items-center gap-2.5 font-display text-display-sm font-bold">
      <Icon name="mail" size={22} className="flex-none" />
      <span>{settingUp}</span>
    </p>
  );
}
