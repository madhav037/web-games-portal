import { Icon } from '../ui/icon';

const promises = ['Free', 'No sign-up', 'Family-safe games'];

export function TrustLine() {
  return (
    <ul className="flex w-full flex-wrap gap-x-3.5 gap-y-1 text-xs font-bold text-soft md:ml-auto md:w-auto md:gap-x-4 md:text-sm">
      {promises.map((promise) => (
        <li key={promise} className="inline-flex items-center gap-1">
          <Icon name="check" size={16} className="text-safe" />
          {promise}
        </li>
      ))}
    </ul>
  );
}
