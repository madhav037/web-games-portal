import type { RoomInvite } from '@wgp/api-contract/friends';
import { inviteLine } from '../../lib/room-invites';
import { roomPath } from '../../lib/room-path';
import { buttonClassName } from '../ui/button';

export function RoomInviteCards({
  invites,
  onDismiss,
}: {
  invites: RoomInvite[];
  onDismiss: (code: string) => void;
}) {
  if (invites.length === 0) return null;
  return (
    <ul aria-label="Room invites" className="grid gap-2.5">
      {invites.map((invite) => (
        <li
          key={invite.roomCode}
          className="grid grid-cols-1 gap-2.5 rounded-lg border-line border-on-brand p-4 wrap-anywhere sun-surface"
        >
          <p className="font-display text-lg leading-tight font-bold">{inviteLine(invite)}</p>
          <p className="text-sm">
            Join opens {invite.fromChatName}&apos;s room in this tab. It goes away by itself after
            10 minutes.
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={roomPath(invite.roomCode)}
              className={buttonClassName({ variant: 'ink', size: 'sm' })}
            >
              Join<span className="sr-only"> {invite.fromChatName}&apos;s room</span>
            </a>
            <button
              type="button"
              className={`${buttonClassName({ variant: 'outline', size: 'sm' })} border-on-brand! bg-transparent! text-on-brand!`}
              onClick={() => onDismiss(invite.roomCode)}
            >
              Dismiss<span className="sr-only"> {invite.fromChatName}&apos;s invite</span>
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
