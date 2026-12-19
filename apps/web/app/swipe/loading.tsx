import { SwipeShell } from '../../components/swipe/swipe-shell';
import { swipeIcons } from '../../components/swipe/swipe-icons';

export default function SwipeLoading() {
  return (
    <SwipeShell icons={swipeIcons} position={<span className="sr-only">Loading games</span>}>
      <div
        aria-hidden="true"
        className="flex w-full flex-1 flex-col justify-center gap-3.5 px-5 motion-safe:animate-skeleton md:mx-auto md:max-w-md"
      >
        <div className="aspect-video w-full rounded-lg bg-skeleton" />
        <div className="h-4 w-2/5 rounded-sm bg-skeleton" />
        <div className="h-8 w-3/4 rounded-sm bg-skeleton" />
        <div className="h-4 w-11/12 rounded-sm bg-skeleton" />
        <div className="h-16 w-38 rounded-full bg-skeleton" />
      </div>
    </SwipeShell>
  );
}
