import type { Game } from '@wgp/api-contract';
import Link from 'next/link';
import { MoreCategories } from '../discovery/more-categories';
import { GameTopBar } from '../game/game-top-bar';
import { MoodChips } from '../home/mood-chips';
import { MosaicSection } from '../home/mosaic-section';
import { SearchField } from '../layout/search-field';
import { Button } from '../ui/button';
import { GameGrid } from '../ui/game-grid';
import { thumbnailAt, type TileGame } from '../ui/game-tile';
import { Icon } from '../ui/icon';
import { SectionHeading } from '../ui/section-heading';
import { MoodDoors, RecentGamesOr } from './error-variants';
import type { PrototypeData } from './prototype-data';

function unseen(games: Game[], seen: TileGame[]): Game[] {
  const slugs = new Set(seen.map(({ slug }) => slug));
  return games.filter(({ slug }) => !slugs.has(slug));
}

function GamesOrRecents({ id, title, games }: { id: string; title: string; games: Game[] }) {
  if (games.length === 0) {
    return <RecentGamesOr look="grid" fallback={<MoodChips />} />;
  }
  return (
    <section aria-labelledby={id}>
      <SectionHeading id={id}>{title}</SectionHeading>
      <div className="mt-3 md:mt-4">
        <GameGrid games={games} />
      </div>
    </section>
  );
}

function Notice({ title, children }: { title: string; children: string }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-lg bg-panel p-4 shadow-lift md:p-6">
      <div className="min-w-0 flex-[1_1_260px]">
        <h1 className="text-display-lg">{title}</h1>
        <p className="mt-1.5 text-soft">{children}</p>
      </div>
      <Button variant="outline" href="/">
        <Icon name="home" size={20} />
        Home
      </Button>
    </section>
  );
}

export function NotFoundA({ data }: { data: PrototypeData }) {
  return (
    <main className="page-container py-4 md:py-6">
      <Notice title="This page isn’t here">
        The link may be old or mistyped. These games are right here, though.
      </Notice>
      <SearchField className="mt-4 md:hidden" />
      <div className="mt-8 md:mt-10">
        <GamesOrRecents id="proto-picks" title="Play one of these" games={data.picks} />
      </div>
      <MoreCategories title="Categories" />
    </main>
  );
}

export function GameNotFoundA({ data }: { data: PrototypeData }) {
  const more = unseen(data.picks, data.matches);
  return (
    <main className="page-container pb-6">
      <GameTopBar />
      <div className="mt-2">
        <Notice title={`${data.lost.title} isn’t here`}>
          This game has left the arcade. Here are the closest ones we have.
        </Notice>
      </div>
      <div className="mt-8 md:mt-10">
        <GamesOrRecents
          id="proto-matches"
          title={data.matches.length > 0 ? 'Closest matches' : 'Play one of these'}
          games={data.matches.length > 0 ? data.matches : data.picks}
        />
      </div>
      {data.matches.length > 0 && more.length > 0 ? (
        <section aria-labelledby="proto-more" className="mt-12 md:mt-14">
          <SectionHeading id="proto-more">Our picks</SectionHeading>
          <div className="mt-3 md:mt-4">
            <GameGrid games={more} aboveTheFold={false} />
          </div>
        </section>
      ) : null}
    </main>
  );
}

function PickCard({ game, label }: { game: TileGame; label: string }) {
  const href = `/game/${game.slug}`;
  return (
    <div className="relative min-w-0 flex-[999_1_420px] -rotate-[1.5deg]">
      <Link
        href={href}
        className="block overflow-hidden rounded-lg border-heavy border-on-brand bg-stage shadow-lift motion-lift"
      >
        <img
          src={thumbnailAt(game.thumbnailUrl, 960) ?? game.thumbnailUrl}
          alt=""
          width={960}
          height={600}
          fetchPriority="high"
          decoding="async"
          className="aspect-[16/10] w-full object-cover"
        />
        <span className="absolute bottom-3 left-3 max-w-[70%] px-2.5 pt-1 pb-0.5 text-base tile-label md:bottom-4 md:left-4 md:text-xl">
          <span className="block text-xs font-extrabold md:text-sm">{label}</span>
          {game.title}
        </span>
      </Link>
      <div className="absolute -right-1 -bottom-3.5 rotate-4 md:-right-3.5 md:-bottom-5.5 md:rotate-5">
        <Button variant="disc" href={href} aria-label={`Play ${game.title}`}>
          <Icon name="play" size={24} className="fill-current" />
          Play
        </Button>
      </div>
    </div>
  );
}

export function NotFoundB({ data, now }: { data: PrototypeData; now: number }) {
  const mosaic = data.picks.filter(({ slug }) => slug !== data.pick?.slug).slice(0, 9);
  return (
    <main className="pb-6">
      <section
        aria-labelledby="proto-lost"
        className="relative isolate pt-8 pb-12 md:pt-14 md:pb-18"
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-1 bg-tomato [clip-path:polygon(0_14px,100%_0,100%_100%,0_100%)] md:[clip-path:polygon(0_26px,100%_0,100%_100%,0_100%)]"
        />
        <div className="page-container flex flex-wrap items-center gap-x-12 gap-y-8 text-on-brand">
          <div className="min-w-0 flex-[1_1_300px]">
            <h1 id="proto-lost" className="text-display-2xl">
              Wrong turn
            </h1>
            <p className="mt-2 max-w-[30ch] font-bold md:mt-3 md:text-xl">
              {data.pick
                ? 'That page isn’t in the arcade. Today’s pick is.'
                : 'That page isn’t in the arcade.'}
            </p>
            <SearchField className="mt-5 max-w-120 md:mt-7" />
          </div>
          {data.pick ? <PickCard game={data.pick} label="Today’s pick" /> : null}
        </div>
      </section>
      <div className="page-container mt-12 md:mt-16">
        {mosaic.length > 0 ? (
          <MosaicSection id="proto-mosaic" title="Or try these" games={mosaic} now={now} />
        ) : (
          <RecentGamesOr look="grid" fallback={null} />
        )}
        <div className="mt-10 md:mt-12">
          <MoodChips />
        </div>
      </div>
    </main>
  );
}

export function GameNotFoundB({ data }: { data: PrototypeData }) {
  const [closest, ...rest] = data.matches;
  const more = [...rest, ...unseen(data.picks, data.matches)].slice(0, 12);
  return (
    <main className="page-container pb-6">
      <GameTopBar />
      <section
        aria-labelledby="proto-gone"
        className="flex flex-wrap items-center gap-x-10 gap-y-6 rounded-lg bg-stage px-5 py-7 text-white md:min-h-[min(56vw,620px)] md:px-12 md:py-12"
      >
        <div className="min-w-0 flex-[1_1_280px]">
          <h1 id="proto-gone" className="text-display-xl">
            {data.lost.title} has left the arcade
          </h1>
          <p className="mt-2 font-bold md:text-xl">
            {closest ? 'This is the closest game we have.' : 'Pick another game below.'}
          </p>
          {closest ? (
            <div className="mt-6">
              <Button variant="sun" size="lg" href={`/game/${closest.slug}`}>
                <Icon name="play" size={22} className="fill-current" />
                Play it now
              </Button>
            </div>
          ) : null}
        </div>
        {closest ? (
          <Link
            href={`/game/${closest.slug}`}
            tabIndex={-1}
            aria-hidden="true"
            className="relative block min-w-0 flex-[1_1_320px] overflow-hidden rounded-md shadow-float"
          >
            <span className="absolute bottom-2.5 left-2.5 px-2.5 pt-1 pb-0.5 text-base tile-label md:text-xl">
              {closest.title}
            </span>
            <img
              src={thumbnailAt(closest.thumbnailUrl, 960) ?? closest.thumbnailUrl}
              alt=""
              width={960}
              height={600}
              decoding="async"
              className="aspect-[16/10] w-full object-cover"
            />
          </Link>
        ) : null}
      </section>
      <div className="mt-8 md:mt-10">
        <GamesOrRecents id="proto-more-like" title="More to play" games={more} />
      </div>
    </main>
  );
}

function FindIt({
  title,
  words,
  matches,
  intro,
}: {
  title: string;
  words: string;
  matches: Game[];
  intro: string;
}) {
  return (
    <>
      <h1 className="text-display-xl">{title}</h1>
      <p className="mt-2 text-soft">{intro}</p>
      <SearchField defaultValue={words} className="mt-5 max-w-160" />
      {matches.length > 0 ? (
        <section aria-labelledby="proto-found" className="mt-8 md:mt-10">
          <SectionHeading id="proto-found" seeAllHref={`/search?q=${encodeURIComponent(words)}`}>
            Closest matches
          </SectionHeading>
          <div className="mt-3 md:mt-4">
            <GameGrid games={matches.slice(0, 6)} />
          </div>
        </section>
      ) : null}
    </>
  );
}

export function NotFoundC({ data }: { data: PrototypeData }) {
  return (
    <main className="page-container py-4 md:py-8">
      <FindIt
        title="Let’s find your game"
        words={data.lost.words}
        matches={data.matches}
        intro={
          data.lost.words
            ? `This page isn’t here, so we searched for “${data.lost.words}” instead.`
            : 'This page isn’t here. Search for a game, or pick a mood.'
        }
      />
      {data.matches.length === 0 ? (
        <nav aria-label="Moods" className="mt-8">
          <MoodDoors />
        </nav>
      ) : null}
      <MoreCategories title="Or pick a category" />
    </main>
  );
}

export function GameNotFoundC({ data }: { data: PrototypeData }) {
  return (
    <main className="page-container pb-6">
      <GameTopBar />
      <div className="mt-4">
        <FindIt
          title={`Looking for ${data.lost.title}?`}
          words={data.lost.words}
          matches={data.matches}
          intro="That game has left the arcade. These are the closest ones we have."
        />
      </div>
      <MoreCategories title="Or pick a category" />
    </main>
  );
}
