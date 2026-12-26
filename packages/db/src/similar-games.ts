import { Prisma, type PrismaClient } from './generated/client.js';

export const closeMatchMinScore = 4;
export const indexableMatchCount = 8;
export const gamesLikeLimit = 24;
export const sharedTagLimit = 3;

export interface SharedName {
  slug: string;
  name: string;
}

export interface SimilarGameMatch {
  id: string;
  score: number;
  minutesThisWeek: number | null;
  sharedCategories: SharedName[];
  sharedTags: SharedName[];
}

export interface SimilarGames {
  matchCount: number;
  games: SimilarGameMatch[];
}

interface SharedRow extends SharedName {
  gameId: string;
  kind: 'category' | 'tag';
}

interface PlayWindow {
  days: number;
  minimumPlays: number;
}

export async function rankSimilarGames(
  db: PrismaClient,
  gameId: string,
  {
    limit,
    minScore = closeMatchMinScore,
    playWindow,
  }: { limit: number; minScore?: number; playWindow: PlayWindow },
): Promise<SimilarGames> {
  const today = new Date().toISOString().slice(0, 10);
  // shortcut: scores every active Game per request, move to a table the worker fills after each Feed sync if the load test needs it
  const ranked = await db.$queryRaw<
    { id: string; score: number; minutesThisWeek: number | null; matchCount: number }[]
  >`
    with mine_c as (select category_id from game_categories where game_id = ${gameId}::uuid),
         mine_t as (select tag_id from game_tags where game_id = ${gameId}::uuid),
         score as (
           select game_id, sum(w) as s from (
             select gc.game_id, 3 as w from game_categories gc join mine_c using (category_id)
             union all
             select gt.game_id, 1 from game_tags gt join mine_t using (tag_id)
           ) shared group by game_id),
         week as (
           select game_id, sum(minutes)::int as minutes from game_stats_daily
           where date > ${today}::date - ${playWindow.days}::int and date <= ${today}::date
           group by game_id having sum(plays) >= ${playWindow.minimumPlays}::int),
         candidates as (
           select g.id, g.published_at, coalesce(score.s, 0)::int as score, week.minutes
           from games g left join score on score.game_id = g.id
             left join week on week.game_id = g.id
           where g.status = 'active' and g.id <> ${gameId}::uuid)
    select id, score, minutes as "minutesThisWeek", (count(*) over ())::int as "matchCount"
    from candidates
    where score >= ${minScore}
    order by score desc, coalesce(minutes, 0) desc, published_at desc, id desc
    limit ${limit}`;
  if (ranked.length === 0) return { matchCount: 0, games: [] };
  const ids = ranked.map(({ id }) => id);
  const shared = await db.$queryRaw<SharedRow[]>`
    select * from (
      select gc.game_id as "gameId", 'category' as kind, c.slug, c.name,
        (select count(*) from game_categories x join games g on g.id = x.game_id
         where x.category_id = c.id and g.status = 'active') as size
      from game_categories gc join categories c on c.id = gc.category_id
      where gc.game_id = any(${ids}::uuid[])
        and gc.category_id in (select category_id from game_categories where game_id = ${gameId}::uuid)
      union all
      select gt.game_id, 'tag', t.slug, t.name,
        (select count(*) from game_tags x join games g on g.id = x.game_id
         where x.tag_id = t.id and g.status = 'active')
      from game_tags gt join tags t on t.id = gt.tag_id
      where gt.game_id = any(${ids}::uuid[])
        and gt.tag_id in (select tag_id from game_tags where game_id = ${gameId}::uuid)
    ) shared order by size, name`;
  const namesOf = (id: string, kind: SharedRow['kind'], limit?: number) =>
    shared
      .filter((row) => row.gameId === id && row.kind === kind)
      .slice(0, limit)
      .map(({ slug, name }) => ({ slug, name }));
  return {
    matchCount: ranked[0]?.matchCount ?? 0,
    games: ranked.map(({ id, score, minutesThisWeek }) => ({
      id,
      score,
      minutesThisWeek,
      sharedCategories: namesOf(id, 'category'),
      sharedTags: namesOf(id, 'tag', sharedTagLimit),
    })),
  };
}

export interface GamesLikePage {
  id: string;
  slug: string;
  updatedAt: Date;
}

export async function listIndexableGamesLikePages(
  db: PrismaClient,
  { afterSlug, limit, gameIds }: { afterSlug?: string; limit: number; gameIds?: string[] },
): Promise<GamesLikePage[]> {
  // shortcut: skips each Game's largest Category, but a Game without one still visits every Game sharing its Tags; move to a table the worker fills after each Feed sync if many large-Tag Games lack a Category
  return db.$queryRaw<GamesLikePage[]>`
    with category_sizes as materialized (
      select category_id, count(*) as size from game_categories group by category_id)
    select g.id, g.slug, g.updated_at as "updatedAt"
    from (
      select id, slug, updated_at
      from games
      where status = 'active'
        ${gameIds === undefined ? Prisma.empty : Prisma.sql`and id = any(${gameIds}::uuid[])`}
        ${afterSlug === undefined ? Prisma.empty : Prisma.sql`and slug > ${afterSlug}`}
      order by slug
      offset 0) g
    left join lateral (
      select own.category_id
      from game_categories own join category_sizes on category_sizes.category_id = own.category_id
      where own.game_id = g.id
      order by category_sizes.size desc, own.category_id
      limit 1) largest on true
    where (
        select count(*) from (
          select scored.other_id
          from (
            select shared.other_id, sum(w) as score
            from (
              select b.game_id as other_id, 3 as w
              from game_categories a cross join lateral (
                select game_id from game_categories where category_id = a.category_id offset 0) b
              where a.game_id = g.id and b.game_id <> g.id and a.category_id <> largest.category_id
              union all
              select b.game_id, 1
              from game_tags a cross join lateral (
                select game_id from game_tags where tag_id = a.tag_id offset 0) b
              where a.game_id = g.id and b.game_id <> g.id) shared
            group by shared.other_id
            having sum(w) + 3 * (largest.category_id is not null)::int >= ${closeMatchMinScore}) scored
          where scored.score + 3 * (
              select count(*) from game_categories c
              where c.game_id = scored.other_id and c.category_id = largest.category_id
            ) >= ${closeMatchMinScore}
            and (select other.status from games other where other.id = scored.other_id) = 'active'
          limit ${indexableMatchCount}) close_matches
      ) >= ${indexableMatchCount}
    order by g.slug
    limit ${limit}`;
}
