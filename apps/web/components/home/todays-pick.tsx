import type { GameDetail } from '@wgp/api-contract';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { PickBand } from './pick-band';

const pickDate = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

function hookOf(description: string | null): string | null {
  const firstSentence = description?.split(/(?<=[.!?])\s/)[0]?.trim();
  return firstSentence || null;
}

export function TodaysPick({ game, now }: { game: GameDetail; now: Date }) {
  const hook = hookOf(game.description);
  return (
    <PickBand game={game} label="Today’s pick">
      <p className="flex items-baseline justify-between gap-3 font-display font-bold md:justify-start md:gap-3.5">
        <span className="text-lg md:text-xl">Today’s pick</span>
        <time
          dateTime={now.toISOString().slice(0, 10)}
          className="font-sans text-sm font-extrabold"
        >
          {pickDate.format(now)}
        </time>
      </p>
      <h1 className="mt-0.5 mb-1 text-display-2xl md:mt-1 md:mb-2.5">{game.title}</h1>
      {hook ? (
        <p className="mb-4 line-clamp-2 max-w-[32ch] font-bold md:mb-5.5 md:line-clamp-3 md:text-xl">
          {hook}
        </p>
      ) : null}
      <div className="hidden md:block">
        <Button variant="ink" size="lg" href={`/game/${game.slug}`}>
          <Icon name="play" size={22} className="fill-current" />
          Play now
        </Button>
        <p className="mt-3.5 text-sm font-bold">A new pick every day.</p>
      </div>
    </PickBand>
  );
}
