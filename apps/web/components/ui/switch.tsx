import type { ComponentProps } from 'react';

export function Switch({
  checked,
  className = '',
  ...props
}: Omit<ComponentProps<'button'>, 'role' | 'type'> & { checked: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`relative h-8 w-13 flex-none rounded-full border-line border-ink bg-skeleton p-0 focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-45 after:absolute after:top-0.75 after:left-0.75 after:size-5.25 after:rounded-full after:bg-ink after:transition-[translate] after:duration-200 after:ease-spring after:content-[''] aria-checked:bg-sun aria-checked:after:translate-x-5 aria-checked:after:bg-on-brand ${className}`}
      {...props}
    />
  );
}
