import { Icon } from '../ui/icon';

export function SearchField() {
  return (
    <form action="/search" role="search" className="hidden max-w-140 flex-1 basis-70 md:block">
      <label className="flex h-12.5 items-center gap-2.5 rounded-full border-line border-ink bg-panel px-4.5 text-soft has-focus-visible:focus-ring">
        <Icon name="search" size={20} />
        <input
          type="search"
          name="q"
          placeholder="Find a game"
          aria-label="Search games"
          className="w-full min-w-0 bg-transparent text-lg font-bold text-ink placeholder:text-soft focus-visible:outline-none focus-visible:shadow-none"
        />
      </label>
    </form>
  );
}
