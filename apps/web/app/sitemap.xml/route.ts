import { sitemapIndex } from '../../lib/seo';

export const dynamic = 'force-dynamic';

export function GET(): Response {
  return new Response(sitemapIndex(), { headers: { 'Content-Type': 'application/xml' } });
}
