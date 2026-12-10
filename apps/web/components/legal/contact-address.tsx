import { contactEmail } from '../../lib/legal';
import { TextLink } from './text-link';

export function ContactAddress() {
  const email = contactEmail();
  return email ? (
    <TextLink href={`mailto:${email}`}>{email}</TextLink>
  ) : (
    <>Our contact address is being set up.</>
  );
}
