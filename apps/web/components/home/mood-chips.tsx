import { categoryLooks } from '../../lib/category-looks';
import { moods } from '../../lib/moods';
import { Chip } from '../ui/chip';

export function MoodChips() {
  return (
    <nav aria-labelledby="moods" className="min-w-0">
      <h2 id="moods" className="sr-only text-display-lg md:not-sr-only md:mb-3.5">
        In the mood for
      </h2>
      <ul className="-mx-4 flex gap-2.5 overflow-x-auto px-4 py-1 no-scrollbar md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
        {moods.map(({ label, href, look }) => (
          <li key={href} className="shrink-0">
            <Chip href={href} look={categoryLooks[look]}>
              {label}
            </Chip>
          </li>
        ))}
      </ul>
    </nav>
  );
}
