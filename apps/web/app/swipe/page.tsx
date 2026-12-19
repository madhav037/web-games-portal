import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { actionIcons } from '../../components/game/action-icons';
import { SwipeFeed } from '../../components/swipe/swipe-feed';
import { Icon } from '../../components/ui/icon';
import { swipeFeedOn } from '../../lib/env';
import { listReportReasonsOrNone, listSwipeFeedOrNone } from '../../lib/games';
import { pageMetadata } from '../../lib/seo';
import { siteName } from '../../lib/site';

export const metadata: Metadata = pageMetadata({
  path: '/swipe',
  title: `Swipe through games on ${siteName}`,
  description: `Swipe up through free games one at a time and tap Play on the one you like, on ${siteName}.`,
  indexable: false,
});

export default async function SwipePage() {
  if (!swipeFeedOn()) notFound();
  const [games, reportReasons] = await Promise.all([
    listSwipeFeedOrNone(),
    listReportReasonsOrNone(),
  ]);
  return (
    <SwipeFeed
      games={games}
      reportReasons={reportReasons}
      icons={{
        back: <Icon name="back" size={22} />,
        home: <Icon name="home" size={22} className="text-white" />,
        play: <Icon name="play" size={24} className="fill-current" />,
        next: <Icon name="chevron" size={20} />,
        swipe: <Icon name="phone" size={20} className="shrink-0" />,
        ...actionIcons,
      }}
    />
  );
}
