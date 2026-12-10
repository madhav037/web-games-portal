export function Switch({
  label,
  checked,
  disabled,
  describedBy,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  describedBy?: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative h-8 w-13 flex-none rounded-full border-line border-ink bg-skeleton p-0 after:absolute after:top-0.75 after:left-0.75 after:size-5.25 after:rounded-full after:bg-ink after:transition-[translate] after:duration-200 after:ease-spring aria-checked:bg-sun aria-checked:after:translate-x-5 aria-checked:after:bg-on-brand disabled:cursor-not-allowed disabled:opacity-45"
    />
  );
}
