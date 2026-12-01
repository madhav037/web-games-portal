import type { PrismaClient } from '@wgp/db';
import { categories } from './categories.js';

type ValuesByGame = ReadonlyMap<string, readonly string[]>;

const linksPerInsert = 5_000;

function chunked<T>(rows: readonly T[]): T[][] {
  return Array.from({ length: Math.ceil(rows.length / linksPerInsert) }, (_, index) =>
    rows.slice(index * linksPerInsert, (index + 1) * linksPerInsert),
  );
}

function resolved(slugsByGame: ValuesByGame, idsBySlug: ReadonlyMap<string, string>): ValuesByGame {
  return new Map(
    [...slugsByGame].map(([gameId, slugs]) => [
      gameId,
      slugs.flatMap((slug) => idsBySlug.get(slug) ?? []),
    ]),
  );
}

function changedGames(wanted: ValuesByGame, current: readonly [string, string][]): string[] {
  const currentIds = new Map<string, Set<string>>();
  for (const [gameId, id] of current) {
    currentIds.set(gameId, (currentIds.get(gameId) ?? new Set()).add(id));
  }
  return [...wanted]
    .filter(([gameId, ids]) => {
      const have = currentIds.get(gameId) ?? new Set();
      return ids.length !== have.size || ids.some((id) => !have.has(id));
    })
    .map(([gameId]) => gameId);
}

export async function replaceCategoryLinks(
  prisma: PrismaClient,
  feedId: string,
  slugsByGame: ValuesByGame,
): Promise<string[]> {
  await prisma.$transaction(
    categories.map(({ slug, name }) =>
      prisma.category.upsert({ where: { slug }, create: { slug, name }, update: { name } }),
    ),
  );
  const idsBySlug = new Map(
    (await prisma.category.findMany()).map((category) => [category.slug, category.id]),
  );
  const wanted = resolved(slugsByGame, idsBySlug);
  const current = await prisma.gameCategory.findMany({ where: { game: { feedId } } });
  const changed = changedGames(
    wanted,
    current.map((link) => [link.gameId, link.categoryId]),
  );
  if (changed.length > 0) {
    const links = changed.flatMap((gameId) =>
      (wanted.get(gameId) ?? []).map((categoryId) => ({ gameId, categoryId })),
    );
    await prisma.$transaction([
      prisma.gameCategory.deleteMany({ where: { gameId: { in: changed } } }),
      ...chunked(links).map((data) => prisma.gameCategory.createMany({ data })),
    ]);
  }
  return changed;
}

export async function replaceTagLinks(
  prisma: PrismaClient,
  feedId: string,
  slugsByGame: ValuesByGame,
): Promise<string[]> {
  const slugs = [...new Set([...slugsByGame.values()].flat())];
  await prisma.tag.createMany({
    data: slugs.map((slug) => ({ slug, name: slug.replaceAll('-', ' ') })),
    skipDuplicates: true,
  });
  const idsBySlug = new Map(
    (await prisma.tag.findMany({ where: { slug: { in: slugs } } })).map((tag) => [
      tag.slug,
      tag.id,
    ]),
  );
  const wanted = resolved(slugsByGame, idsBySlug);
  const current = await prisma.gameTag.findMany({ where: { game: { feedId } } });
  const changed = changedGames(
    wanted,
    current.map((link) => [link.gameId, link.tagId]),
  );
  if (changed.length > 0) {
    const links = changed.flatMap((gameId) =>
      (wanted.get(gameId) ?? []).map((tagId) => ({ gameId, tagId })),
    );
    await prisma.$transaction([
      prisma.gameTag.deleteMany({ where: { gameId: { in: changed } } }),
      ...chunked(links).map((data) => prisma.gameTag.createMany({ data })),
    ]);
  }
  return changed;
}
