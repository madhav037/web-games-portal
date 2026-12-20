export const notSaved = "Couldn't save right now, try again";

export function StatusBubble({ text }: { text: string }) {
  return (
    <>
      {text ? (
        <span
          aria-hidden="true"
          data-bubble
          className="absolute top-full right-0 z-10 mt-2 rounded-sm bg-bar px-2.5 py-1 text-xs font-extrabold whitespace-nowrap text-white motion-safe:animate-fade-in"
        >
          {text}
        </span>
      ) : null}
      <span role="status" className="sr-only">
        {text}
      </span>
    </>
  );
}
