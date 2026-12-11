export function OwnerPlaceholder({ children }: { children: string }) {
  return (
    <mark className="rounded-sm bg-skeleton px-1 font-extrabold text-ink">[owner: {children}]</mark>
  );
}
