import type { Presence } from '@wgp/api-contract/friends';
import { presenceLine } from '../../lib/friend-presence';

export function PresenceLine({ presence }: { presence: Presence }) {
  const line = presenceLine(presence);
  if (!line) return null;
  const inRoom = presence.state === 'in-room';
  return (
    <span
      className={`flex items-center gap-1.5 text-sm font-bold ${inRoom ? 'text-ink' : 'text-soft'}`}
    >
      <span
        aria-hidden="true"
        className={`size-2.5 flex-none rounded-full ${inRoom ? 'border-2 border-on-brand bg-sun' : 'bg-safe'}`}
      />
      {line}
    </span>
  );
}
