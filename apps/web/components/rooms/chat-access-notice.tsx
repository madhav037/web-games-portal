import type { ChatAccess } from '@wgp/api-contract/rooms';
import { formatChatPauseEnd } from '../../lib/chat-access';
import { TextLink } from '../legal/text-link';

export const chatAccessTitle = (access: ChatAccess): string =>
  access.state === 'paused' ? 'Chat is paused' : 'Chat is off for your account';

export function ChatAccessNotice({
  access,
  voice = false,
}: {
  access: ChatAccess;
  voice?: boolean;
}) {
  if (access.state === 'paused' && access.until) {
    return (
      <>
        <p className="grid gap-0.5">
          <span className="text-sm text-soft">Chat comes back</span>
          <time dateTime={access.until} className="font-display text-display-md font-bold">
            {formatChatPauseEnd(access.until)}
          </time>
        </p>
        <p className="text-soft">
          An admin checked a report and found a message from you that broke the room rules.
          {voice ? ' Voice is paused until then too.' : null}
        </p>
        <p className="text-soft">
          Every game still plays. Questions? <TextLink href="/contact">Contact us</TextLink>
        </p>
      </>
    );
  }
  return (
    <>
      <p className="text-soft">
        After reports about messages from you, an admin turned chat off for your account. It stays
        off until an admin turns it back on.{voice ? ' Voice is off too.' : null}
      </p>
      <p className="text-soft">
        Every game still plays. Think this is a mistake?{' '}
        <TextLink href="/contact">Contact us</TextLink>
      </p>
    </>
  );
}
