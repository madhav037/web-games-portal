import type { Prisma, PrismaClient } from '@wgp/db';
import { categories } from './categories.js';

type ValuesByGame = ReadonlyMap<string, readonly string[]>;

type Link = [gameId: string, id: string];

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

function changedGames(wanted: ValuesByGame, current: readonly Link[]): string[] {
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

interface LinkTable {
  current: readonly Link[];
  remove: (gameIds: string[]) => Prisma.PrismaPromise<unknown>;
  insert: (links: Link[]) => Prisma.PrismaPromise<unknown>;
}

async function replaceLinks(
  prisma: PrismaClient,
  slugsByGame: ValuesByGame,
  idsBySlug: ReadonlyMap<string, string>,
  table: LinkTable,
): Promise<string[]> {
  const wanted = resolved(slugsByGame, idsBySlug);
  const changed = changedGames(wanted, table.current);
  if (changed.length > 0) {
    const links = changed.flatMap((gameId) =>
      (wanted.get(gameId) ?? []).map((id): Link => [gameId, id]),
    );
    await prisma.$transaction([table.remove(changed), ...chunked(links).map(table.insert)]);
  }
  return changed;
}

export async function replaceCategoryLinks(
  prisma: PrismaClient,
  feedId: string,
  slugsByGame: ValuesByGame,
): Promise<string[]> {
  await prisma.$transaction([
    prisma.category.createMany({
      data: categories.map(({ slug, name }) => ({ slug, name })),
      skipDuplicates: true,
    }),
    ...categories.map(({ slug, name }) =>
      prisma.category.updateMany({ where: { slug, name: { not: name } }, data: { name } }),
    ),
  ]);
  const idsBySlug = new Map(
    (await prisma.category.findMany()).map((category) => [category.slug, category.id]),
  );
  const current = await prisma.gameCategory.findMany({ where: { game: { feedId } } });
  return replaceLinks(prisma, slugsByGame, idsBySlug, {
    current: current.map((link) => [link.gameId, link.categoryId]),
    remove: (gameIds) => prisma.gameCategory.deleteMany({ where: { gameId: { in: gameIds } } }),
    insert: (links) =>
      prisma.gameCategory.createMany({
        data: links.map(([gameId, categoryId]) => ({ gameId, categoryId })),
      }),
  });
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
  const current = await prisma.gameTag.findMany({ where: { game: { feedId } } });
  return replaceLinks(prisma, slugsByGame, idsBySlug, {
    current: current.map((link) => [link.gameId, link.tagId]),
    remove: (gameIds) => prisma.gameTag.deleteMany({ where: { gameId: { in: gameIds } } }),
    insert: (links) =>
      prisma.gameTag.createMany({ data: links.map(([gameId, tagId]) => ({ gameId, tagId })) }),
  });
}
