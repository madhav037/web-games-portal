import Link from 'next/link';

export function SegmentLinks({
  label,
  links,
}: {
  label: string;
  links: { href: string; text: string; current: boolean }[];
}) {
  return (
    <nav aria-label={label} className="flex gap-1 rounded-full bg-skeleton p-1">
      {links.map(({ href, text, current }) => (
        <Link
          key={href}
          href={href}
          aria-current={current ? 'page' : undefined}
          className="inline-flex min-h-11 items-center rounded-full px-4.5 font-display font-bold whitespace-nowrap aria-[current=page]:bg-bar aria-[current=page]:text-white"
        >
          {text}
        </Link>
      ))}
    </nav>
  );
}
