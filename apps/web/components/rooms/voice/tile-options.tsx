'use client';

import { Ellipsis, Flag } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '../../ui/button';

export function TileOptions({ name, onReport }: { name: string; onReport: () => void }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  return (
    <>
      <Button
        variant="icon"
        aria-label={`Options for ${name}`}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen(!open)}
      >
        <Ellipsis size={20} strokeWidth={2.5} aria-hidden="true" />
      </Button>
      <div id={menuId} role="group" aria-label={name} hidden={!open} className="basis-full">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setOpen(false);
            onReport();
          }}
        >
          <Flag size={18} strokeWidth={2.5} aria-hidden="true" />
          Report {name}
        </Button>
      </div>
    </>
  );
}
