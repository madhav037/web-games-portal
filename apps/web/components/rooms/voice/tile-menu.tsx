'use client';

import { Flag } from 'lucide-react';
import { Button } from '../../ui/button';

export function TileMenu({ name, onReport }: { name: string; onReport: () => void }) {
  return (
    <div
      role="group"
      aria-label={name}
      className="grid justify-items-start gap-2 rounded-md border-line border-ink bg-panel px-3 py-2.5 text-ink"
    >
      <span className="font-display font-bold">{name}</span>
      <Button variant="outline" size="sm" onClick={onReport}>
        <Flag size={18} strokeWidth={2.5} aria-hidden="true" />
        Report {name}
      </Button>
    </div>
  );
}
