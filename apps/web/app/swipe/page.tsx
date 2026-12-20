import type { Metadata } from 'next';
import { SwipeFeed } from '../../components/swipe/swipe-feed';
import { swipeIcons } from '../../components/swipe/swipe-icons';
import { listReportReasonsOrNone, listSwipeFeedOrUnavailable } from '../../lib/games';
import { pageMetadata } from '../../lib/seo';
import { siteName } from '../../lib/site';
import { swipePath } from '../../lib/swipe-path';

export const metadata: Metadata = pageMetadata({
  path: swipePath,
  title: `Swipe through games on ${siteName}`,
  description: `Swipe up through free games one at a time and tap Play on the one you like, on ${siteName}.`,
  indexable: false,
});

export default async function SwipePage() {
  const [games, reportReasons] = await Promise.all([
    listSwipeFeedOrUnavailable(),
    listReportReasonsOrNone(),
  ]);
  return <SwipeFeed games={games} reportReasons={reportReasons} icons={swipeIcons} />;
}
