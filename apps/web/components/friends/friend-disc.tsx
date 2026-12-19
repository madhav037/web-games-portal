export function FriendDisc({ chatName, large = false }: { chatName: string; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid flex-none place-items-center rounded-full bg-skeleton font-display ${
        large ? 'size-16 text-display-md' : 'size-10 text-lg'
      }`}
    >
      {chatName.charAt(0).toUpperCase()}
    </span>
  );
}
