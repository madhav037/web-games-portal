import type { PrismaClient } from '@wgp/db';
import type { PlayEventsPayloadV1 } from '@wgp/jobs';

export async function insertPlayEvents(
  prisma: PrismaClient,
  { receivedAt, events }: PlayEventsPayloadV1,
): Promise<void> {
  const games = await prisma.game.findMany({
    where: { slug: { in: [...new Set(events.map((event) => event.gameSlug))] } },
    select: { id: true, slug: true },
  });
  const gameIds = new Map(games.map(({ id, slug }) => [slug, id]));
  const ts = new Date(receivedAt);
  const rows = events.flatMap(({ type, gameSlug, viewId, seq, durationMs, source }) => {
    const gameId = gameIds.get(gameSlug);
    if (!gameId) return [];
    return [
      {
        ts,
        gameId,
        type,
        viewId,
        seq: BigInt(seq),
        durationMs: durationMs === undefined ? null : BigInt(durationMs),
        source: source ?? null,
      },
    ];
  });
  if (rows.length === 0) return;
  await prisma.playEvent.createMany({ data: rows, skipDuplicates: true });
}
