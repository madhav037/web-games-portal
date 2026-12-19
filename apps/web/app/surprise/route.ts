import { randomGameOrNone } from '../../lib/games';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const game = await randomGameOrNone();
  return new Response(null, {
    status: 307,
    headers: {
      location: game ? `/game/${game.slug}` : '/browse',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex',
    },
  });
}
