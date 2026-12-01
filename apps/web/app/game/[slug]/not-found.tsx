import Link from 'next/link';

export default function GameNotFound() {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-display-xl font-bold">Game not found</h1>
      <p className="mt-4">This Game does not exist or is no longer available.</p>
      <Link href="/" className="mt-4 inline-block underline">
        Back to all Games
      </Link>
    </main>
  );
}
