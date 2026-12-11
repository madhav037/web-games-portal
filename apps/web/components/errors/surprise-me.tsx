import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

export function SurpriseMe({
  size,
  variant = 'outline',
}: {
  size?: 'md' | 'lg';
  variant?: 'outline' | 'sun';
}) {
  return (
    <Button variant={variant} size={size} href="/surprise" rel="nofollow" prefetch={false}>
      <Icon name="surprise" size={size === 'lg' ? 22 : 20} />
      Surprise me
    </Button>
  );
}
