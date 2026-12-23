import { Icon } from '../ui/icon';

export function SearchField({
  defaultValue,
  autoFocus = false,
  className = '',
  label,
}: {
  defaultValue?: string;
  autoFocus?: boolean;
  className?: string;
  label?: string;
}) {
  return (
    <form action="/search" role="search" aria-label={label} className={className}>
      <label className="flex h-12.5 items-center gap-2 rounded-full border-line border-ink bg-panel px-4.5 text-soft has-focus-visible:focus-ring">
        <Icon name="search" size={20} />
        <input
          type="search"
          name="q"
          defaultValue={defaultValue}
          autoFocus={autoFocus}
          maxLength={100}
          enterKeyHint="search"
          placeholder="Find a game"
          aria-label="Search games"
          className="w-full min-w-0 bg-transparent text-lg font-bold text-ink placeholder:text-soft focus-visible:outline-none focus-visible:shadow-none"
        />
      </label>
    </form>
  );
}
