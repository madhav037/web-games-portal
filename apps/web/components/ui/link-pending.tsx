'use client';

import { useLinkStatus } from 'next/link';

export function LinkPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-hidden="true"
      className="absolute inset-0 rounded-[inherit] bg-stage/35 motion-safe:animate-skeleton"
    />
  );
}
