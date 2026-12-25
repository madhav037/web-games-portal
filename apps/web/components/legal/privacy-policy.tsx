import { adsenseClient } from '../../lib/ads';
import { legalPages, privacyWithAdsUpdated } from '../../lib/legal';
import { siteName } from '../../lib/site';
import { ContactAddress } from './contact-address';
import { type LegalSection, LegalPage } from './legal-page';
import { OwnerPlaceholder } from './owner-placeholder';
import { TextLink } from './text-link';

const [privacy] = legalPages;

const advertising: LegalSection = {
  id: 'advertising',
  title: 'Advertising',
  body: (
    <>
      <p>
        Google AdSense shows ads on the Game page and the home page. Ads never appear on the admin,
        Account or friend-room pages.
      </p>
      <p>
        <b>In the European Economic Area, the UK and Switzerland</b>, and wherever we can&apos;t
        tell the country, ads show only after you choose &ldquo;Allow&rdquo; for ads. Until then our
        pages load nothing from Google for ads.
      </p>
      <p>
        <b>Everywhere else, the US included</b>, ads show unless you opt out. To opt out, choose
        &ldquo;Do Not Sell or Share My Personal Information&rdquo; at the bottom of every page, or
        &ldquo;No thanks&rdquo; for ads in Cookie settings. That opt-out stays until you change it
        or clear this site&apos;s data in your browser.
      </p>
      <p>
        To know which rule applies, a page with ads asks our server, which reads the country of your
        connection, answers with the rule only, and stores nothing. Before that answer, your
        browser&apos;s time zone only decides whether to keep room for an ad.
      </p>
      <p>
        <b>Every ad we ask for is non-personalised</b>, because this is a family-safe site. Google
        picks it from the page and your rough location, not from what you did before.
      </p>
      <p>
        Google receives the address of the page, your type of device and browser, your IP address
        and its own cookies or device identifiers, and uses them to show and measure ads, to limit
        how often you see the same one and to stop fraud. We never send Google your Account, your
        email address or anything you type.
      </p>
      <p>
        Google&apos;s advertising cookies are set on Google&apos;s own domains, not ours, and are
        governed by Google&apos;s policies:{' '}
        <TextLink href="https://policies.google.com/technologies/partner-sites" newTab>
          how Google uses information from sites that use its services
        </TextLink>{' '}
        and{' '}
        <TextLink href="https://policies.google.com/technologies/ads" newTab>
          how Google uses cookies in advertising
        </TextLink>
        .
      </p>
      <p>
        You can say no at any time in Cookie settings, at the bottom of every page. Saying no hides
        every ad space at once and no new ad is requested. The ad script already loaded stays until
        the page next loads in full, and our site can&apos;t delete Google&apos;s cookies; you can
        clear them in your browser settings. An &ldquo;Allow&rdquo; lasts 12 months. If your browser
        sends Global Privacy Control, no ads show, in every country, even if you allowed them
        before.
      </p>
    </>
  ),
};

const sections = (withAds: boolean): LegalSection[] => [
  {
    id: 'who',
    title: 'Who we are',
    body: (
      <>
        <p>
          {siteName} is a free website of browser games. It is run by{' '}
          <OwnerPlaceholder>legal name</OwnerPlaceholder>,{' '}
          <OwnerPlaceholder>postal address</OwnerPlaceholder>.
        </p>
        <p>
          You can reach us by email: <ContactAddress />
        </p>
      </>
    ),
  },
  {
    id: 'short',
    title: 'The short version',
    body: (
      <ul>
        <li>Every game is free, and you never need an Account to play.</li>
        <li>If you play as a Guest, we keep nothing about you on our servers.</li>
        <li>
          {withAds
            ? 'We never sell your personal information for money. Google shows ads on two kinds of page, and you can opt out.'
            : "We don't sell or share your personal information."}
        </li>
      </ul>
    ),
  },
  {
    id: 'device',
    title: 'What stays on your device',
    body: (
      <>
        <p>
          Your browser keeps a few things in its storage for this site, so the site works the way
          you left it. We can&apos;t see them unless you log in, as the next section explains:
        </p>
        <ul>
          <li>
            <b>Recently played</b>: the last games you opened, with their names and pictures.
          </li>
          <li>
            <b>Guest Ratings</b>: the thumbs up or down you gave while not logged in, and whether we
            have already told you they stay on this device.
          </li>
          <li>
            <b>Your age-screen answer</b>: only whether you are 13 or older, from your answer or
            from logging in to an Account that already confirmed it. The year you type is never
            kept, here or on our servers.
          </li>
          <li>
            <b>A visit counter</b> that decides when to offer installing the site, and whether we
            already offered it.
          </li>
          <li>
            <b>Login hints</b>: the first letter of your email while you are logged in, so the page
            shows your Account button straight away, and a game you tapped the heart on while
            logging in, so it can be added to Favorites afterwards.
          </li>
          <li>
            <b>Your Consent choice</b>
            {withAds
              ? ': whether you allowed analytics and ads or said no thanks to each, and when.'
              : ': whether you allowed analytics or said no thanks, and when.'}
          </li>
          {withAds && (
            <li>
              <b>Your ads rule</b>: whether ads wait for your yes where you are or show by default,
              never the country itself.
            </li>
          )}
          <li>
            For the length of a visit only: that this visit was counted, and which games already
            showed you what to play next.
          </li>
        </ul>
        <p>To remove them, clear this site&apos;s data in your browser settings.</p>
      </>
    ),
  },
  {
    id: 'account',
    title: 'What an Account holds',
    body: (
      <>
        <p>You don&apos;t need an Account. If you make one, we keep:</p>
        <ul>
          <li>your email address;</li>
          <li>
            the time you confirmed you are 13 or older, never the year you typed or your birthday;
          </li>
          <li>
            how you log in: an email link, or Google (we keep the account number Google gives us for
            you and your email address, nothing else from Google);
          </li>
          <li>
            your sessions: a scrambled form of each login token, when it was last used and when it
            ends;
          </li>
          <li>
            your Favorites, your Recently played games and how often you played them, and your
            Ratings;
          </li>
          <li>Challenge links you made while logged in.</li>
          <li>
            if you use friend rooms: your chat name, the rooms you are in and the messages you send
            there, as the Friend rooms section explains.
          </li>
          <li>
            if you add friends: who your Friends are, the Friend links you made and whether your
            Friends see your activity, as the Friends and Presence sections explain.
          </li>
        </ul>
        <p>
          When you log in, the Recently played games and Guest Ratings on your device are added to
          your Account, and the Guest Ratings are then removed from the device.
        </p>
      </>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookies we set',
    body: (
      <>
        <p>We set two cookies, and both are strictly necessary:</p>
        <ul>
          <li>
            <b>__Host-session</b> keeps you logged in. It ends 90 days after you last use the site,
            or when you log out.
          </li>
          <li>
            <b>__Host-oauth-state</b> lasts 10 minutes and is only set while you log in with Google,
            to make sure the answer comes from the login you started.
          </li>
        </ul>
        <p>
          If you choose &ldquo;Allow analytics&rdquo;, Google Analytics sets two more cookies,{' '}
          <b>_ga</b> and <b>_ga_&lt;id&gt;</b>
          {`, which tell one visit from another. They last about 2 years, Google's default, unless we shorten that. If you choose “No thanks”, or don't answer, they are never set. ${withAds ? 'Where ads show, Google sets its own cookies, as the Advertising section explains.' : 'We set no advertising cookies.'}`}
        </p>
      </>
    ),
  },
  {
    id: 'analytics',
    title: 'Analytics',
    body: (
      <>
        <p>
          We use Google Analytics to see which pages people visit and where they come from, so we
          can improve the site. It runs only after you choose &ldquo;Allow analytics&rdquo; in the
          banner; until then nothing is sent to Google.
        </p>
        <p>
          It receives the page address without anything after a &ldquo;?&rdquo; or &ldquo;#&rdquo;,
          the page title, the page you came from, your type of device and browser, and a rough
          location worked out from your IP address, which Google does not store. It never receives
          your Account, your email address or anything you type. Google signals and ad
          personalisation are off, and nothing is sent from the admin pages.
        </p>
        <p>
          You can change your answer at any time in Cookie settings, at the bottom of every page.
          Your answer lasts 12 months, then the site asks again. If your browser sends Global
          Privacy Control, we treat it as &ldquo;No thanks&rdquo; and don&apos;t show the banner;
          you can still allow analytics in Cookie settings.
        </p>
      </>
    ),
  },
  ...(withAds ? [advertising] : []),
  {
    id: 'plays',
    title: 'Play counts',
    body: (
      <p>
        When a game starts, and while it is on screen, your browser tells us which game it is and
        for how long it was visible, with a random number made for that page view that is forgotten
        when you leave it. We use these counts to find popular games. A play count carries no
        Account, cookie, device id or IP address. Your IP address and that random number are used
        for one minute to limit how many counts can be sent, and your IP address is not stored with
        the count.
      </p>
    ),
  },
  {
    id: 'challenge',
    title: 'Challenge links',
    body: (
      <p>
        A Challenge link holds the game and a line you picked from our list. It carries no name and
        no free text. If you were logged in, the link is tied to your Account. Your IP address is
        used for one hour to limit how many links one address can make, and is not stored with the
        link.
      </p>
    ),
  },
  {
    id: 'rooms',
    title: 'Friend rooms and chat',
    body: (
      <>
        <p>
          A friend room is a private room for one game, opened from an invite link, with a chat for
          up to 8 logged-in friends. Guests can play the game in a room but cannot read or send
          messages.
        </p>
        <p>
          For a room we keep its game, its link code, who made it and who is in it (when each person
          joined, left or was removed). For chat we keep the chat name you pick, which is never your
          email, and each message with who sent it and when.
        </p>
        <p>
          Only the people in the room see its messages and chat names; they are never shown on a
          public page. Messages are deleted 30 days after they are sent. A room with no message for
          30 days closes, and a room is deleted 30 days after it closes, with everyone&apos;s place
          in it. When you delete your Account, your messages, your places in rooms and your chat
          name are deleted at once; a room you own passes to the friend who joined it earliest, or
          closes if nobody else is in it.
        </p>
        <p>
          To deliver messages live, your browser keeps a connection open to our chat server while a
          room is open. The server keeps no messages: it passes on what our main server sends, and
          forgets it.
        </p>
        <p>
          If you report a message or a member in a room, we keep who reported, who was reported, the
          room, the reason you picked and a copy of up to 20 of the room&apos;s messages ending at
          the reported one, with their chat names and times, so our team can still read them after
          the messages themselves are deleted. Only our admins see a report. The person you report
          is never told who reported them. The copy is kept while the report is open and for 30 days
          after an admin decides it; the record of the report is deleted 180 days after that
          decision. If you delete your Account, your messages are removed from every report&apos;s
          copy, reports about you are closed and their copy is deleted, and your strikes are
          deleted.
        </p>
        <p>
          If you block someone you met in a room, we keep that you blocked them and when. From then
          on neither of you sees the other&apos;s messages in any room. They are never told, and
          nobody else sees your blocked list. A block is kept until you unblock them, from a
          room&apos;s member list or your Account page, or until you delete your Account.
        </p>
        <p>
          If an admin upholds a report, the reported Account gets a strike, and we keep when it was
          given and by which admin. The messages the report was about are hidden from the room.
          Strikes are deleted after 180 days.
        </p>
        <p>
          A first strike pauses chat for 24 hours, a second within 180 days pauses it for 7 days,
          and a third switches chat off until an admin turns it back on. For serious harm, such as
          sexual messages or an adult contacting a younger player, an admin can switch chat off at
          once without a strike. We keep when a pause ends, or when chat was switched off, with the
          Account. While chat is paused or off, the Account leaves the rooms it is in and cannot
          make, join or chat in a room; the room panel says why and until when. It can still play
          every game. If you think it is a mistake, <TextLink href="/contact">contact us</TextLink>.
        </p>
      </>
    ),
  },
  {
    id: 'friends',
    title: 'Friends and Friend links',
    body: (
      <>
        <p>
          You add a Friend by sending them a Friend link from your Friends page. Nobody can find you
          by searching, and there are no suggestions. A Friend link works once and stops after 7
          days. Anyone who opens it while logged in sees your chat name, so send it only to someone
          you know.
        </p>
        <p>
          For each Friend link we keep its code, who made it, when it was made and when it stops
          working. A link is deleted when it is used, and an expired link is deleted the next night.
          For Friends we keep which two Accounts are Friends and since when. Friends see each
          other&apos;s chat name, never an email.
        </p>
        <p>
          When you invite a Friend into a room, we hold the invite (the room, who sent it and when
          it stops) only in memory for 10 minutes. It is never stored in our database, and it goes
          when it is dismissed, the room closes or you stop being Friends.
        </p>
        <p>
          When you delete your Account, your Friends, your Friend links, your Presence and the Room
          invites sent to you are deleted at once, you leave your Friends&apos; lists, and the
          invites you sent stop showing.
        </p>
      </>
    ),
  },
  {
    id: 'presence',
    title: 'Presence: what your Friends see',
    body: (
      <>
        <p>
          Your Friends see what you are doing right now: in a room (with its game), playing a game,
          online on your Friends page, or nothing. They never see a room&apos;s code, when you were
          last on, or anything you did before.
        </p>
        <p>
          We hold this only in memory, for at most 10 minutes: 1 minute for online and in a room,
          renewed while the page stays open, and 10 minutes after you open a game. It is never
          stored in our database and there is no history. To deliver it live, your Friends page
          keeps a connection open to our chat server, which passes it on and keeps nothing.
        </p>
        <p>
          This starts off: your Friends see nothing until you turn on &quot;Show my activity to
          friends&quot; on your Friends page. Turn it off again and they see nothing at once; you
          still see the activity of Friends who turned theirs on.
        </p>
      </>
    ),
  },
  {
    id: 'voice',
    title: 'Voice in friend rooms',
    body: (
      <>
        <p>
          In a friend room you can tap Join voice to talk with up to 3 friends. Your microphone is
          only used after you tap Join voice and allow it, and you can turn it off or leave at any
          time.
        </p>
        <p>
          Voice is never recorded or stored. Audio goes straight from your browser to your
          friends&apos; browsers, encrypted, and never through our servers. We keep only your place
          in Voice, for 45 seconds at a time while you stay in it, so the room knows who is talking.
        </p>
        <p>
          To connect directly, the people in Voice with you can see your IP address, unless we relay
          all Voice through a relay service. A relay service passes on audio it cannot read, and
          sees IP addresses as any network does.
        </p>
      </>
    ),
  },
  {
    id: 'reports',
    title: 'Reports',
    body: (
      <p>
        When you report a problem with a game, we keep the game and the reason you picked. Nothing
        else. Your IP address is used for one hour to limit how many reports one address can send,
        and is not stored with the report.
      </p>
    ),
  },
  {
    id: 'logs',
    title: 'Logs and error reports',
    body: (
      <>
        <p>
          Our servers write one log line per request with a request number, the kind of request, the
          page or API route, the result and how long it took. No IP address, Account or email goes
          into the logs. Logs are kept for 14 to 30 days.
        </p>
        <p>
          When something breaks, an error report goes to Sentry. Before it leaves, we remove
          cookies, login tokens, IP addresses, email addresses and the query part of web addresses.
        </p>
        <p>
          To stop abuse, login requests use your IP address, and a scrambled form of your email
          address, for up to one hour in a counter. An email login link waits for you for 15 minutes
          with your email address and age answer, and is then forgotten.
        </p>
      </>
    ),
  },
  {
    id: 'services',
    title: 'Services that handle data for us',
    body: (
      <ul>
        <li>Google, when you choose to log in with Google.</li>
        <li>Resend, which sends login emails to the address you type.</li>
        <li>Sentry, for error reports with personal data removed.</li>
        <li>Google Analytics, only if you choose &ldquo;Allow analytics&rdquo;.</li>
        {withAds && <li>Google AdSense, on the pages where ads show.</li>}
        <li>
          Playgama, GamePix and GameDistribution, the game Feeds. Each game is served by its Feed
          inside a frame on our page. The Feed&apos;s own ads, cookies and privacy policy apply
          inside the game.
        </li>
        <li>
          Our hosting: <OwnerPlaceholder>hosting provider</OwnerPlaceholder>, and Cloudflare when it
          sits in front of the site.
        </li>
      </ul>
    ),
  },
  {
    id: 'keep',
    title: 'How long we keep things',
    body: (
      <>
        <ul>
          <li>Sessions: until 90 days after last use, or until you log out.</li>
          <li>
            Play counts: 30 days, then only daily totals per game, which say nothing about you.
          </li>
          <li>Logs: 14 to 30 days. Error reports: as long as Sentry keeps them, about 30 days.</li>
          <li>
            Chat messages: 30 days. Friend rooms: closed after 30 days without a message, deleted 30
            days after they close. Chat reports: their copy of messages until 30 days after an admin
            decides them, the report itself 180 days after that. Blocks: until you unblock or delete
            your Account. Strikes: 180 days.
          </li>
          <li>Friend links: until used, or deleted the night after they stop working.</li>
          <li>Friends: until either of you removes the other or deletes your Account.</li>
          <li>Presence: at most 10 minutes, in memory only.</li>
          <li>Voice: never recorded; your place in Voice lasts 45 seconds unless renewed.</li>
          <li>Your Account: until you delete it.</li>
        </ul>
        <p>
          You can delete your Account yourself on the{' '}
          <TextLink href="/account">Account page</TextLink>. That removes your email address, login
          methods, Favorites, Recently played, Ratings, friend-room chat, Friends and Friend links
          at once, ends every session and unties your Challenge links from you. An empty record with
          no email stays behind so the deletion is final.
        </p>
      </>
    ),
  },
  {
    id: 'children',
    title: 'Children',
    body: (
      <>
        <p>
          {siteName} is for a general audience and is not directed to children under 13. Before
          anyone makes an Account, an age screen asks for their birth year. Only people who are 13
          or older can make an Account; anyone can play as a Guest, which keeps nothing about them
          on our servers.
        </p>
        <p>
          If we learn that a child under 13 made an Account, we delete it. Parents can tell us at
          our Contact address: <ContactAddress />
        </p>
      </>
    ),
  },
  {
    id: 'rights',
    title: 'Your rights',
    body: (
      <>
        <p>
          <b>California (CCPA and CPRA):</b> you can ask to know what we hold about you, to correct
          it and to delete it.{' '}
          {withAds
            ? 'Showing ads through Google may count as “sharing” personal information under this law and similar laws in other US states, so you can opt out at any time with “Do Not Sell or Share My Personal Information” at the bottom of every page. It works at once, you need no Account, and Cookie settings shows that we honored it. We honor Global Privacy Control as the same request. We'
            : "We don't sell or share personal information, and we"}{' '}
          won&apos;t treat you differently for asking.
        </p>
        <p>
          <b>EU and UK (GDPR):</b> you can ask for access to your data, to correct it or delete it,
          and object to how we use it. You can also complain to your data protection regulator.
        </p>
        <p>
          <b>Analytics:</b> you can withdraw your consent at any time in Cookie settings, at the
          bottom of every page. Google Analytics then stops straight away and its cookies are
          removed. We honour Global Privacy Control as a &ldquo;No thanks&rdquo;.
        </p>
        {withAds && (
          <p>
            <b>Ads:</b> you can withdraw your consent or opt out at any time in Cookie settings. The
            ad spaces go at once and no new ad is requested. We honour Global Privacy Control as a
            &ldquo;No thanks&rdquo; for ads too.
          </p>
        )}
        <p>
          To use any of these rights, write to <ContactAddress />
        </p>
      </>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: (
      <p>
        When what we keep or who handles it changes, we update this policy and the date at the top
        of the page.
      </p>
    ),
  },
];

export function PrivacyPolicy({ withAds = Boolean(adsenseClient) }: { withAds?: boolean }) {
  return (
    <LegalPage
      title="Privacy policy"
      updated={withAds ? privacyWithAdsUpdated : privacy.updated}
      sections={sections(withAds)}
    />
  );
}
