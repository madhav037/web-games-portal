const showMoreAfter = 220;

export function ClampedText({ text, className = '' }: { text: string; className?: string }) {
  const long = text.length > showMoreAfter;
  return (
    <div className="group/clamp">
      <p
        className={`leading-relaxed whitespace-pre-line ${long ? 'line-clamp-3 group-has-[details[open]]/clamp:line-clamp-none' : ''} ${className}`}
      >
        {text}
      </p>
      {long ? (
        <details className="group">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center font-display font-bold underline underline-offset-4 [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Show more</span>
            <span className="hidden group-open:inline">Show less</span>
          </summary>
        </details>
      ) : null}
    </div>
  );
}
