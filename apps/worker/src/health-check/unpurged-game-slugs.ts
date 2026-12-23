import type { Prisma, PrismaClient } from '@wgp/db';

export async function rememberUnpurgedGameSlugs(
  prisma: Prisma.TransactionClient,
  feedId: string,
  gameSlugs: string[],
): Promise<string[]> {
  const [feed] = await prisma.$queryRaw<{ gameSlugs: string[] }[]>`
    UPDATE feeds
    SET health_check_unpurged_game_slugs = ARRAY(
      SELECT DISTINCT unnest(health_check_unpurged_game_slugs || ${gameSlugs}::text[])
    )
    WHERE id = ${feedId}::uuid
    RETURNING health_check_unpurged_game_slugs AS "gameSlugs"`;
  return (feed?.gameSlugs ?? []).sort();
}

export async function forgetPurgedGameSlugs(
  prisma: PrismaClient,
  feedName: string,
  gameSlugs: string[],
): Promise<void> {
  await prisma.$executeRaw`
    UPDATE feeds
    SET health_check_unpurged_game_slugs = ARRAY(
      SELECT unnest(health_check_unpurged_game_slugs) EXCEPT SELECT unnest(${gameSlugs}::text[])
    )
    WHERE name = ${feedName}`;
}

export async function unpurgedGameSlugs(prisma: PrismaClient, feedName: string): Promise<string[]> {
  const feed = await prisma.feed.findUnique({
    where: { name: feedName },
    select: { healthCheckUnpurgedGameSlugs: true },
  });
  return (feed?.healthCheckUnpurgedGameSlugs ?? []).sort();
}
