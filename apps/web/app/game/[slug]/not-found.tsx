import Link from 'next/link';

export default function GameNotFound() {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-bold">Game not found</h1>
      <p className="mt-4">This Game does not exist or is no longer available.</p>
      <Link
        href="/"
        className="mt-4 inline-block underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
      >
        Back to all Games
      </Link>
    </main>
  );
}
