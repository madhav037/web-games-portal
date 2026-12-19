export const tileArtClassName = 'aspect-square w-full rounded-md bg-skeleton';

export function TileSkeleton() {
  return (
    <div aria-hidden="true" className="motion-safe:animate-skeleton">
      <div className={tileArtClassName} />
      <div className="mt-2 h-3 w-3/4 rounded-sm bg-skeleton" />
    </div>
  );
}
