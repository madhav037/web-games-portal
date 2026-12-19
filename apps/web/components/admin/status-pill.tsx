import type { GameStatus, HiddenReason } from '@wgp/api-contract/admin';
import { statusReason } from '../../lib/admin';
import { Icon } from '../ui/icon';

const looks: Record<GameStatus, string> = {
  active: 'border-ink bg-panel text-ink',
  hidden: 'border-bar bg-bar text-white',
  broken: 'border-on-brand bg-tomato text-on-brand',
};

const pillClassName =
  'inline-flex min-h-6.5 items-center gap-1 rounded-full border-2 px-2.5 text-xs font-extrabold whitespace-nowrap';

const labels: Record<GameStatus, string> = { active: 'Active', hidden: 'Hidden', broken: 'Broken' };

export function StatusPill({
  status,
  hiddenReason,
}: {
  status: GameStatus;
  hiddenReason: HiddenReason | null;
}) {
  const reason = statusReason(status, hiddenReason);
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
    <span title={title} className={`${pillClassName} border-ink bg-sun text-on-brand`}>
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
    <span className={`${pillClassName} border-ink bg-sun text-on-brand`}>
      {suggested ? 'Suggested, not reviewed' : 'Not suggested, not reviewed'}
    </span>
  );
}
