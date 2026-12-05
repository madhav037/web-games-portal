import type { GameDetail } from '@wgp/api-contract';
import Link from 'next/link';
import { Button } from '../ui/button';
import { thumbnailAt, thumbnailSrcSet } from '../ui/game-tile';
import { Icon } from '../ui/icon';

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
  const href = `/game/${game.slug}`;
  const hook = hookOf(game.description);
  return (
    <section aria-label="Today’s pick" className="relative isolate pt-6.5 md:pt-11.5">
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-1 bg-tomato [clip-path:polygon(0_14px,100%_0,100%_100%,0_100%)] md:[clip-path:polygon(0_26px,100%_0,100%_100%,0_100%)]"
      />
      <div className="page-container flex flex-wrap-reverse items-end gap-x-12 gap-y-4 text-on-brand md:gap-y-7">
        <div className="relative -mb-11 min-w-0 flex-[999_1_520px] -rotate-[1.5deg] md:-mb-15">
          <Link
            href={href}
            tabIndex={-1}
            aria-hidden="true"
            className="block overflow-hidden rounded-lg border-heavy border-on-brand bg-stage shadow-lift"
          >
            <picture>
              <source media="(max-width: 767px)" srcSet={thumbnailAt(game.thumbnailUrl, 480)} />
              <img
                src={game.thumbnailUrl}
                srcSet={thumbnailSrcSet(game.thumbnailUrl, [960, 1280])}
                sizes="(min-width: 1024px) 760px, 100vw"
                alt=""
                width={1280}
                height={720}
                fetchPriority="high"
                decoding="async"
                className="aspect-[16/10] w-full object-cover motion-safe:animate-drift md:aspect-video"
              />
            </picture>
          </Link>
          <div className="absolute -right-1 -bottom-3.5 rotate-4 md:-right-3.5 md:-bottom-5.5 md:rotate-5">
            <Button variant="disc" href={href} aria-label={`Play ${game.title}`}>
              <Icon name="play" size={24} className="fill-current" />
              Play
            </Button>
          </div>
        </div>
        <div className="min-w-0 flex-[1_1_300px] md:pb-17.5">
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
            <Button variant="ink" size="lg" href={href}>
              <Icon name="play" size={22} className="fill-current" />
              Play now
            </Button>
            <p className="mt-3.5 text-sm font-bold">A new pick every day.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
