import type { Game, GameDetail } from '@wgp/api-contract';
import { apiClient, loadOptional } from '../../lib/api';

export type LostPage = { words: string; title: string };

export type PrototypeData = {
  lost: LostPage;
  pick: GameDetail | null;
  picks: Game[];
  matches: Game[];
};

const fillerWords = new Set(['game', 'games', 'play', 'online', 'free', 'en']);

export function lostPageOf(path: string): LostPage {
  const words = path
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !fillerWords.has(word));
  return {
    words: words.join(' '),
    title: words
      .map((word) =>
        /\d/.test(word) ? word.toUpperCase() : word[0]?.toUpperCase() + word.slice(1),
      )
      .join(' '),
  };
}

async function pickOrNone(): Promise<GameDetail | null> {
  try {
    return await apiClient(AbortSignal.timeout(3000)).getTodaysPick();
  } catch {
    return null;
  }
}

async function searchOrNone(words: string): Promise<Game[]> {
  if (!words) return [];
  return loadOptional('Matches', async (api) => {
    const all = (await api.searchGames({ q: words, limit: 12 })).data;
    if (all.length > 0) return all;
    const list = words.split(' ');
    const score = (title: string) =>
      list.reduce(
        (sum, word, index) => sum + (title.toLowerCase().includes(word) ? list.length - index : 0),
        0,
      );
    const any = (await api.searchGames({ q: list.join(' or '), limit: 12 })).data;
    return any.toSorted((a, b) => score(b.title) - score(a.title));
  });
}

export async function loadPrototypeData(path: string): Promise<PrototypeData> {
  const lost = lostPageOf(path);
  const [pick, featured, newest, matches] = await Promise.all([
    pickOrNone(),
    loadOptional(
      'Our picks',
      async (api) => (await api.listGames({ featured: true, limit: 12 })).data,
    ),
    loadOptional('Newest', async (api) => (await api.listGames({ limit: 13 })).data),
    searchOrNone(lost.words),
  ]);
  const picks = (featured.length > 0 ? featured : newest).filter(({ slug }) => slug !== pick?.slug);
  return { lost, pick, picks: picks.slice(0, 12), matches };
}
