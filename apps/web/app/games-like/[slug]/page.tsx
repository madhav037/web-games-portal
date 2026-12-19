import type { Metadata } from 'next';
import { ClosestMatch } from '../../../components/games-like/closest-match';
import { GamesLikeHeader } from '../../../components/games-like/games-like-header';
import { MatchFacts } from '../../../components/games-like/match-facts';
import { Button } from '../../../components/ui/button';
import { Chip } from '../../../components/ui/chip';
import { GameGrid } from '../../../components/ui/game-grid';
import { JsonLd } from '../../../components/ui/json-ld';
import { SectionHeading } from '../../../components/ui/section-heading';
import { getGamesLikeOrNotFound } from '../../../lib/games';
import { lookOf } from '../../../lib/category-looks';
import { browseMoreLinks } from '../../../lib/games-like';
import { gamePath } from '../../../lib/game-path';
import { gamesLikeCopy, gamesLikePath, pageMetadata } from '../../../lib/seo';
import { listingPageGraph } from '../../../lib/structured-data';
import { shareImage } from '../../../lib/thumbnails';

// shortcut: rendered on every request so the build needs no running API (catalog reads are cached instead, ADR 0011), revisit page ISR or edge caching at the hosting decision (T9/T16)
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const gamesLike = await getGamesLikeOrNotFound((await params).slug);
  return pageMetadata({
    ...gamesLikeCopy(gamesLike),
    path: gamesLikePath(gamesLike.game.slug),
    image: shareImage({ thumbnailUrl: gamesLike.game.thumbnailUrl, shareImageUrl: null }),
    indexable: gamesLike.indexable,
  });
}

export default async function GamesLikePage({ params }: Params) {
  const gamesLike = await getGamesLikeOrNotFound((await params).slug);
  const { game, games } = gamesLike;
  const [closest, ...alsoClose] = games;
  const browse = browseMoreLinks(game);
  return (
    <main className="page-container py-4 md:py-6">
      <JsonLd
        items={listingPageGraph(
          [
            { name: game.title, path: gamePath(game.slug) },
            { name: `Games like ${game.title}`, path: gamesLikePath(game.slug) },
          ],
          games,
        )}
      />
      <GamesLikeHeader gamesLike={gamesLike} />
      {closest ? <ClosestMatch item={closest} /> : null}
      {alsoClose.length > 0 ? (
        <section aria-labelledby="also-close" className="mt-9 md:mt-10">
          <SectionHeading id="also-close">Also close</SectionHeading>
          <div className="mt-3.5">
            <GameGrid
              games={alsoClose}
              aboveTheFold={false}
              noteOf={(item) => <MatchFacts item={item} />}
            />
          </div>
        </section>
      ) : null}
      <nav aria-labelledby="browse-more" className="mt-10 md:mt-12">
        <SectionHeading id="browse-more">Browse more</SectionHeading>
        <ul className="mt-3.5 flex flex-wrap gap-2.5">
          {browse.categories.map(({ href, slug, name }) => (
            <li key={href}>
              <Chip href={href} look={lookOf(slug)}>
                {name}
              </Chip>
            </li>
          ))}
          {browse.tags.map(({ href, name }) => (
            <li key={href}>
              <Button variant="outline" size="sm" href={href}>
                {name}
              </Button>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
