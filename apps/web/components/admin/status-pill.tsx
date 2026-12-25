import type {
  ChatAccess,
  GameStatus,
  HiddenReason,
  SwipeFeedCheck,
  SwipeFeedTurnedDownReason,
} from '@wgp/api-contract/admin';
import { statusReason, swipeFeedCheckLabel, turnedDownReasonLabel } from '../../lib/admin';
import { Icon } from '../ui/icon';
import { formatChatPauseEnd } from '../../lib/chat-access';

const looks: Record<GameStatus, string> = {
  active: 'border-ink bg-panel text-ink',
  hidden: 'border-bar bg-bar text-white',
  broken: 'border-on-brand bg-tomato text-on-brand',
};

const pillShape =
  'inline-flex min-h-6.5 items-center gap-1 rounded-full border-2 px-2.5 text-xs font-extrabold';
const pillClassName = `${pillShape} whitespace-nowrap`;

const flagLook = 'border-ink bg-sun text-on-brand';

const labels: Record<GameStatus, string> = { active: 'Active', hidden: 'Hidden', broken: 'Broken' };

export function StatusPill({
  status,
  hiddenReason,
  needsCheck,
}: {
  status: GameStatus;
  hiddenReason: HiddenReason | null;
  needsCheck?: boolean;
}) {
  const reason = statusReason(status, hiddenReason, needsCheck);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className={`${pillClassName} ${looks[status]}`}>
        {status === 'active' ? <Icon name="check" size={16} className="text-safe" /> : null}
        {labels[status]}
      </span>
      {reason ? <span className="text-xs font-bold text-soft">{reason}</span> : null}
    </span>
  );
}

export function FlagPill({ label, title }: { label: string; title: string }) {
  return (
    <span title={title} className={`${pillClassName} ${flagLook}`}>
      <span aria-hidden="true">{label}</span>
      <span className="sr-only">{title}</span>
    </span>
  );
}

export function SwipeFeedPill({
  approved,
  suggested,
}: {
  approved: boolean | null;
  suggested: boolean;
}) {
  if (approved === true) {
    return (
      <span className={`${pillClassName} ${looks.active}`}>
        <Icon name="check" size={16} className="text-safe" />
        In swipe feed
      </span>
    );
  }
  if (approved === false) {
    return <span className={`${pillClassName} ${looks.hidden}`}>Turned down</span>;
  }
  return (
    <span className={`${pillClassName} ${flagLook}`}>
      {suggested ? 'Suggested, not reviewed' : 'Not suggested, not reviewed'}
    </span>
  );
}

export function SwipeFeedMarker({
  approved,
  suggested,
  turnedDownReason,
}: {
  approved: boolean | null;
  suggested: boolean;
  turnedDownReason: SwipeFeedTurnedDownReason | null;
}) {
  if (turnedDownReason) {
    return (
      <span className="text-xs font-bold text-soft">
        Turned down: {turnedDownReasonLabel(turnedDownReason)}
      </span>
    );
  }
  if (approved !== true && !(suggested && approved === null)) return null;
  return (
    <span
      title={approved ? 'In swipe feed' : 'Swipe: suggested'}
      className="inline-flex items-center gap-1 text-xs font-extrabold whitespace-nowrap"
    >
      <Icon name="phone" size={16} />
      {approved ? 'In feed' : 'Review'}
    </span>
  );
}

export function SwipeFeedReasons({ checks }: { checks: SwipeFeedCheck[] }) {
  return (
    <ul aria-label="Swipe feed checks" className="flex flex-wrap gap-1.5">
      {checks.map((check) => (
        <li key={check.rule} className={`${pillShape} ${check.passed ? flagLook : looks.hidden}`}>
          <Icon name={check.passed ? 'check' : 'close'} size={16} />
          <span className="sr-only">{check.passed ? 'Passed: ' : 'Failed: '}</span>
          {swipeFeedCheckLabel(check)}
        </li>
      ))}
    </ul>
  );
}

export function ChatAccessPill({ access }: { access: ChatAccess }) {
  if (access.state === 'removed') {
    return <span className={`${pillClassName} ${looks.hidden}`}>Chat removed</span>;
  }
  if (access.state === 'paused' && access.until) {
    return (
      <span className={`${pillClassName} border-on-brand bg-sun text-on-brand`}>
        Paused until <time dateTime={access.until}>{formatChatPauseEnd(access.until)}</time>
      </span>
    );
  }
  return (
    <span className={`${pillClassName} ${looks.active}`}>
      <Icon name="check" size={16} className="text-safe" />
      Chat on
    </span>
  );
}
