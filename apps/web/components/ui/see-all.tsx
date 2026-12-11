import { Button } from './button';

export function SeeAll({ href }: { href: string }) {
  return (
    <Button variant="text" href={href}>
      See all
    </Button>
  );
}
