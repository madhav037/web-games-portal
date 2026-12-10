import { privacyPath, termsPage } from '../../lib/legal';
import { siteName } from '../../lib/site';
import { ContactAddress } from './contact-address';
import { type LegalSection, LegalPage } from './legal-page';
import { OwnerPlaceholder } from './owner-placeholder';
import { TextLink } from './text-link';

const sections: LegalSection[] = [
  {
    id: 'who',
    title: 'Who we are',
    body: (
      <>
        <p>
          {siteName} is a free website of browser games. It is run by{' '}
          <OwnerPlaceholder>legal name</OwnerPlaceholder>. By using the site you agree to these
          terms. Our <TextLink href={privacyPath}>privacy policy</TextLink> explains what we keep
          about you.
        </p>
        <p>
          You can reach us by email: <ContactAddress />
        </p>
      </>
    ),
  },
  {
    id: 'using',
    title: 'Using the site',
    body: (
      <>
        <p>
          Every game is free, for your own personal use. You don&apos;t need an Account to play.
        </p>
        <p>Please don&apos;t:</p>
        <ul>
          <li>copy the site or its lists of games with automated tools;</li>
          <li>send so many requests that the site slows down for others;</li>
          <li>fake plays, Ratings or reports to change what the site shows;</li>
          <li>try to get into parts of the site, or Accounts, that aren&apos;t yours.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'games',
    title: 'Games',
    body: (
      <p>
        The games come from outside Feeds and are shown inside a frame on our page, as they are. A
        game may change, stop working or disappear at any time. Inside a game, the Feed&apos;s own
        ads and terms apply.
      </p>
    ),
  },
  {
    id: 'accounts',
    title: 'Accounts',
    body: (
      <ul>
        <li>Accounts are for people 13 and older. The age screen asks before anyone makes one.</li>
        <li>One Account is for one person. Keep access to your email and sign-in to yourself.</li>
        <li>
          You can delete your Account at any time on the{' '}
          <TextLink href="/account">Account page</TextLink>.
        </li>
        <li>We may close an Account that misuses the site.</li>
      </ul>
    ),
  },
  {
    id: 'challenges',
    title: 'Challenge links and Ratings',
    body: (
      <p>
        Challenge links and Ratings only use the choices the site offers: a line from our list and a
        thumbs up or down. We may remove any of them.
      </p>
    ),
  },
  {
    id: 'ownership',
    title: 'Our name and the games',
    body: (
      <p>
        The {siteName} name, logo and the look of the site are ours. Each game belongs to its maker.
        Using the site gives you no rights to either beyond playing.
      </p>
    ),
  },
  {
    id: 'rights-holders',
    title: 'Rights holders',
    body: (
      <>
        <p>
          If a game uses your characters, brand or other work without permission, send us a link to
          it. We will look at it and take the game down when it should not be here. Write to:{' '}
          <ContactAddress />
        </p>
        <p>
          Copyright notices under the DMCA:{' '}
          <OwnerPlaceholder>DMCA designated agent, if registered</OwnerPlaceholder>.
        </p>
      </>
    ),
  },
  {
    id: 'warranty',
    title: 'No promises, and limits',
    body: (
      <p>
        We provide the site and the games as they are, without any promise that they work all the
        time or suit a purpose. As far as the law allows, we are not responsible for losses from
        using the site or a game, such as lost progress in a game.
      </p>
    ),
  },
  {
    id: 'law',
    title: 'Governing law',
    body: (
      <p>
        These terms are governed by the law of <OwnerPlaceholder>state or country</OwnerPlaceholder>
        .
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: (
      <p>
        When these terms change, we update them here and the date at the top of the page. Using the
        site after a change means you accept the new terms.
      </p>
    ),
  },
];

export function TermsOfUse() {
  return <LegalPage title="Terms of use" updated={termsPage.updated} sections={sections} />;
}
