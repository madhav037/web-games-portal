import type { ReportReason, SwipeGame } from '@wgp/api-contract';
import { gamePath } from '../../lib/game-path';
import type { ActionIcons } from '../game/action-icons';
import { FavoriteButton } from '../game/favorite-button';
import { RatingButtons } from '../game/rating-buttons';
import { ReportProblem, ReportProvider } from '../game/report-problem';
import { ShareIconButton } from '../game/share-button';
import { Button } from '../ui/button';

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
      <div
        role="group"
        aria-label={`Actions for ${game.title}`}
        className="flex shrink-0 flex-wrap items-center gap-x-1 gap-y-1.5 bg-panel px-2 py-1.5 text-ink"
      >
        <RatingButtons
          slug={game.slug}
          likedPercent={game.likedPercent}
          likeIcon={icons.like}
          dislikeIcon={icons.dislike}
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
        <Button variant="text" href={gamePath(game.slug)} prefetch={false}>
          Open full page
        </Button>
      </div>
    </ReportProvider>
  );
}
