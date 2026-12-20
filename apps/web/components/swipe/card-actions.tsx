import type { ReportReason, SwipeGame } from '@wgp/api-contract';
import type { ActionIcons } from '../game/action-icons';
import { FavoriteButton } from '../game/favorite-button';
import { RatingButtons } from '../game/rating-buttons';
import { ReportProblem, ReportProvider } from '../game/report-problem';
import { ShareIconButton } from '../game/share-button';

const iconRow = [
  'mt-2 grid grid-cols-5 items-center justify-items-center *:first:contents',
  "[&_[aria-label='Rate_this_game']]:contents",
  "[&_[aria-label='Rate_this_game']_button]:size-11 [&_[aria-label='Rate_this_game']_button]:gap-0",
  "[&_[aria-label='Rate_this_game']_button]:border-0 [&_[aria-label='Rate_this_game']_button]:bg-transparent",
  "[&_[aria-label='Rate_this_game']_button]:px-0 [&_[aria-label='Rate_this_game']_button]:text-[0px]",
  "[&_[aria-label='Rate_this_game']_[aria-pressed=true]]:bg-transparent",
  "[&_[aria-label='Rate_this_game']_[aria-pressed=true]]:text-ink",
  '[&_[aria-expanded]]:size-11 [&_[aria-expanded]]:gap-0 [&_[aria-expanded]]:px-0',
  '[&_[aria-expanded]]:text-[0px] [&_[aria-expanded]]:text-ink',
  '[&_[aria-expanded]+div]:absolute [&_[aria-expanded]+div]:inset-x-0',
  '[&_[aria-expanded]+div]:bottom-full [&_[aria-expanded]+div]:mt-0 [&_[aria-expanded]+div]:mb-2',
  '[&_[aria-expanded]+div]:shadow-float',
  '[&_[data-reported]_span]:gap-0 [&_[data-reported]]:text-[0px]',
  '[&_[data-thanks]]:absolute [&_[data-thanks]]:inset-x-0 [&_[data-thanks]]:bottom-full',
  '[&_[data-thanks]]:mt-0 [&_[data-thanks]]:mb-2 [&_[data-thanks]]:shadow-float',
  '[&_:has(>[data-bubble])]:static [&_[data-bubble]]:top-auto [&_[data-bubble]]:right-3',
  '[&_[data-bubble]]:bottom-full [&_[data-bubble]]:mt-0 [&_[data-bubble]]:mb-2',
  '[&_.toast-bar]:absolute [&_.toast-bar]:bottom-full [&_.toast-bar]:mb-2',
].join(' ');

export function CardActions({
  game,
  reportReasons,
  icons,
}: {
  game: SwipeGame;
  reportReasons: ReportReason[];
  icons: ActionIcons;
}) {
  return (
    <ReportProvider slug={game.slug} doneIcon={icons.done}>
      <div role="group" aria-label={`Actions for ${game.title}`} className={iconRow}>
        <RatingButtons
          slug={game.slug}
          likeIcon={icons.like}
          dislikeIcon={icons.dislike}
          closeIcon={icons.close}
        />
        <FavoriteButton slug={game.slug} icon={icons.heart} />
        <ShareIconButton
          title={game.title}
          slug={game.slug}
          icon={icons.share}
          doneIcon={icons.shared}
        />
        <ReportProblem
          reasons={reportReasons}
          picks={[]}
          icon={icons.report}
          reasonIcon={icons.reason}
          thanksIcon={icons.thanks}
        />
      </div>
    </ReportProvider>
  );
}
