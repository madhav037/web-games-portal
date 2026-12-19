import type { GameDetail, SimilarGame } from '@wgp/api-contract';
import type { ReactNode } from 'react';
import { lookOf } from '../../lib/category-looks';
import { listChallengeLinesOrNone, listReportReasonsOrNone } from '../../lib/games';
import { devicesOf } from '../../lib/plays-on';
import { Chip } from '../ui/chip';
import { ClampedText } from '../ui/clamped-text';
import { Icon } from '../ui/icon';
import { RatingButtons } from './rating-buttons';
import { ReportProblem } from './report-problem';
import { PlayWithMeButton } from './share-button';

function platformLine(game: GameDetail): string {
  const devices = devicesOf(game);
  const facts = devices ? [devices] : [];
  if (game.orientation === 'landscape' && game.playsOnPhone) facts.push('plays sideways on phones');
  if (game.hasInGamePurchases) facts.push('has optional in-game purchases');
  return facts.join(' · ');
}

export async function GameHeading({
  game,
  friendsAction,
}: {
  game: GameDetail;
  friendsAction: ReactNode;
}) {
  const category = game.categories[0];
  const lines = await listChallengeLinesOrNone();
  return (
    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 md:mt-5">
      <div className="min-w-0">
        <h1 className="text-display-lg md:text-display-xl">{game.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {category ? (
            <Chip href={`/category/${category.slug}`} look={lookOf(category.slug)} size="sm">
              {category.name}
            </Chip>
          ) : null}
          {game.likedPercent === null ? null : (
            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold">
              <Icon name="like" size={16} />
              {`${game.likedPercent}% liked`}
            </span>
          )}
          <span className="text-sm font-bold text-soft">{platformLine(game)}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <RatingButtons
          slug={game.slug}
          likeIcon={<Icon name="like" size={20} className="in-aria-pressed:fill-current" />}
          dislikeIcon={<Icon name="dislike" size={20} className="in-aria-pressed:fill-current" />}
          closeIcon={<Icon name="close" size={20} className="text-white" />}
        />
        {friendsAction}
        <PlayWithMeButton
          title={game.title}
          slug={game.slug}
          lines={lines}
          icon={<Icon name="friends" size={20} />}
          doneIcon={<Icon name="check" size={20} />}
          moreIcon={<Icon name="chevron" size={20} />}
          pickedIcon={<Icon name="check" size={20} className="invisible in-aria-pressed:visible" />}
        />
      </div>
    </div>
  );
}

export async function ReportControl({ picks }: { picks: SimilarGame[] }) {
  return (
    <ReportProblem
      reasons={await listReportReasonsOrNone()}
      picks={picks}
      icon={<Icon name="report" size={20} />}
      reasonIcon={<Icon name="chevron" size={20} className="shrink-0 -rotate-90" />}
      thanksIcon={<Icon name="check" size={24} className="shrink-0 text-safe" />}
    />
  );
}

const screens = { landscape: 'Landscape', portrait: 'Portrait', both: 'Any way up' } as const;

export function AboutGame({ game }: { game: GameDetail }) {
  const facts: [string, string][] = [];
  if (game.howToPlay) facts.push(['How to play', game.howToPlay]);
  const devices = devicesOf(game);
  if (devices) facts.push(['Plays on', devices]);
  if (game.orientation) facts.push(['Screen', screens[game.orientation]]);
  facts.push(['In-game purchases', game.hasInGamePurchases ? 'Yes, optional' : 'None']);
  return (
    <section aria-labelledby="about-game" className="mt-10 max-w-[80ch] md:mt-12">
      <h2 id="about-game" className="text-display-lg">
        About {game.title}
      </h2>
      {game.description ? (
        <div className="mt-2.5">
          <ClampedText text={game.description} className="text-soft" />
        </div>
      ) : null}
      <dl className="mt-5 divide-y divide-skeleton border-y border-skeleton">
        {facts.map(([term, detail]) => (
          <div key={term} className="grid gap-1 py-3 sm:grid-cols-[11rem_1fr] sm:gap-4">
            <dt className="font-display font-bold">{term}</dt>
            <dd>
              <ClampedText text={detail} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
