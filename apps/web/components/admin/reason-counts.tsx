export function ReasonCounts<Reason extends string>({
  counts,
  label,
}: {
  counts: { reason: Reason; count: number }[];
  label: (reason: Reason) => string;
}) {
  return (
    <ul aria-label="Open reports" className="flex flex-wrap gap-1.5">
      {counts.map(({ reason, count }) => (
        <li
          key={reason}
          className="rounded-full border-2 border-skeleton px-2 text-xs font-bold whitespace-nowrap"
        >
          <b className="font-extrabold">{count}</b> {label(reason)}
        </li>
      ))}
    </ul>
  );
}
