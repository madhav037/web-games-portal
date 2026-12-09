import type { Game } from '@wgp/api-contract';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

export function SurpriseMe({
  game,
  size,
  variant = 'outline',
}: {
  game: Game | undefined;
  size?: 'md' | 'lg';
  variant?: 'outline' | 'sun';
}) {
  if (!game) return null;
  return (
    <Button variant={variant} size={size} href={`/game/${game.slug}`}>
      <Icon name="surprise" size={size === 'lg' ? 22 : 20} />
      Surprise me
    </Button>
  );
}
