import { contactPage } from '../../lib/legal';
import { Card } from '../ui/card';
import { LargeContactAddress } from './contact-address';
import { type LegalSection, LegalPage } from './legal-page';
import { TextLink } from './text-link';

const sections: LegalSection[] = [
  {
    id: 'include',
    title: 'What to include',
    body: (
      <ul>
        <li>The game&apos;s name, or a link to it.</li>
        <li>What went wrong, and on which phone or computer.</li>
      </ul>
    ),
  },
  {
    id: 'broken',
    title: 'A game is broken?',
    body: (
      <p>
        Use <b>Report a problem</b> under the game. It&apos;s quicker, and it only sends the reason
        you pick.
      </p>
    ),
  },
  {
    id: 'privacy',
    title: 'Privacy requests',
    body: (
      <p>
        Write to us to ask what we hold about you, to correct it or to delete it. If you have an
        Account, you can also delete it yourself on the{' '}
        <TextLink href="/account">Account page</TextLink>.
      </p>
    ),
  },
  {
    id: 'parents',
    title: 'Parents and rights holders',
    body: (
      <p>
        If your child under 13 made an Account, send us its email address and we will delete it. If
        a game uses your characters or brand, send us a link to it.
      </p>
    ),
  },
];

export function ContactUs() {
  return (
    <LegalPage
      title="Contact us"
      updated={contactPage.updated}
      contents={false}
      sections={sections}
      intro={
        <Card>
          <p className="text-sm font-extrabold text-soft">Email us at</p>
          <LargeContactAddress />
          <p className="font-bold">You don&apos;t need an Account to write to us.</p>
        </Card>
      }
    />
  );
}
