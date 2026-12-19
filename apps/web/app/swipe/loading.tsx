import { SwipeShell } from '../../components/swipe/swipe-shell';

export default function SwipeLoading() {
  return (
    <SwipeShell>
      <p className="sr-only">Loading games</p>
      <div
        aria-hidden="true"
        className="absolute inset-x-3 bottom-[calc(92px+env(safe-area-inset-bottom))] flex flex-col gap-3 rounded-lg bg-panel p-3.5 motion-safe:animate-skeleton"
      >
        <div className="h-6 w-3/5 rounded-sm bg-skeleton" />
        <div className="h-4 w-2/5 rounded-sm bg-skeleton" />
        <div className="h-11 w-full rounded-sm bg-skeleton" />
      </div>
    </SwipeShell>
  );
}
