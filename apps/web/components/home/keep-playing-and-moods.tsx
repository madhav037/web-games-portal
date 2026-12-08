import { KeepPlayingSlot } from './keep-playing';
import { MoodChips } from './mood-chips';

export function KeepPlayingAndMoods({ className = '' }: { className?: string }) {
  return (
    <div className={`flex flex-wrap items-start gap-x-12 gap-y-6 md:gap-y-7 ${className}`}>
      <KeepPlayingSlot className="min-w-0 flex-[999_1_520px]" />
      <div className="min-w-0 flex-[1_1_340px]">
        <MoodChips />
      </div>
    </div>
  );
}
