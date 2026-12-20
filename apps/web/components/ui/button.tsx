import Link from 'next/link';
import type { ComponentProps } from 'react';

const sunLook =
  'border-heavy border-on-brand sun-surface px-7 font-display focus-visible:ring-2 focus-visible:ring-white';

const variants = {
  ink: 'bg-bar px-7 font-display text-white',
  sun: `${sunLook} shadow-press`,
  'sun-flat': sunLook,
  outline:
    'border-line border-ink bg-panel px-5 font-display text-ink aria-pressed:bg-ink aria-pressed:text-ground',
  text: 'min-h-11 px-2.5 text-sm text-soft',
  disc: 'size-21.5 flex-col gap-0 border-heavy border-on-brand sun-surface font-display text-lg leading-none shadow-press md:size-32 md:text-2xl',
  icon: 'size-11',
  avatar: 'size-11 border-line border-on-brand sun-surface font-display text-xl leading-none',
};

const iconTones = {
  clear: 'text-ink',
  sun: 'sun-surface',
  outline: 'text-ink md:border-line md:border-ink md:bg-panel',
  toggle: 'border-line border-ink bg-panel text-ink aria-pressed:bg-ink aria-pressed:text-ground',
};

const sizes = {
  sm: 'min-h-11 text-base',
  md: 'min-h-12 text-base',
  lg: 'min-h-14 text-xl',
};

const segments = {
  start: 'rounded-r-none',
  end: 'rounded-l-none border-l-0 px-3.5!',
};

type Look =
  | {
      variant: 'ink' | 'sun' | 'sun-flat' | 'outline';
      size?: keyof typeof sizes;
      tone?: never;
      segment?: keyof typeof segments;
    }
  | { variant: 'text'; size?: never; tone?: never; segment?: never }
  | {
      variant: 'disc' | 'avatar';
      size?: never;
      tone?: never;
      segment?: never;
      'aria-label': string;
    }
  | {
      variant: 'icon';
      size?: never;
      tone?: keyof typeof iconTones;
      segment?: never;
      'aria-label': string;
    };

type Target =
  | Omit<ComponentProps<typeof Link>, 'className'>
  | (Omit<ComponentProps<'button'>, 'className'> & { href?: undefined });

type ButtonProps = Look & Target;

interface ButtonLook {
  variant: keyof typeof variants;
  size?: keyof typeof sizes;
  tone?: keyof typeof iconTones;
  segment?: keyof typeof segments;
}

export function buttonClassName({
  variant,
  size = 'md',
  tone = 'clear',
  segment,
}: ButtonLook): string {
  return [
    'inline-flex items-center justify-center gap-2 rounded-full font-bold motion-press motion-safe:hover:-translate-y-0.5 disabled:opacity-45',
    variants[variant],
    variant === 'ink' || variant === 'sun' || variant === 'sun-flat' || variant === 'outline'
      ? sizes[size]
      : '',
    variant === 'icon' ? iconTones[tone] : '',
    segment ? segments[segment] : '',
  ].join(' ');
}

export function Button({ variant, size, tone, segment, ...target }: ButtonProps) {
  const className = buttonClassName({ variant, size, tone, segment });

  if (target.href === undefined) return <button type="button" {...target} className={className} />;
  return <Link {...target} className={className} />;
}
