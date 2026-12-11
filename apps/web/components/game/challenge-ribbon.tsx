'use client';

import { useEffect, useRef, useState } from 'react';
import { browserApi } from '../../lib/browser-api';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

function useCountOpenOnce(code: string) {
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    browserApi()
      .then((api) => api.countChallengeOpen(code))
      .catch(() => undefined);
  }, [code]);
}

export function ChallengeRibbon({ code, message }: { code: string; message: string }) {
  const [open, setOpen] = useState(true);
  useCountOpenOnce(code);
  if (!open) return null;
  return (
    <section
      aria-label="Message from a friend"
      className="-mx-4 flex flex-wrap items-center gap-x-3 py-1.5 pr-1 pl-4 sun-surface md:mx-0 md:mt-3 md:rounded-lg md:py-1.5 md:pr-1.5 md:pl-5"
    >
      <p className="flex items-center gap-2 text-sm font-extrabold">
        <Icon name="friends" size={18} />A friend sent you this game
      </p>
      <p className="order-last basis-full pb-1.5 font-display text-xl leading-[1.1] font-bold md:order-none md:basis-auto md:pb-0">
        “{message}”
      </p>
      <span className="ml-auto">
        <Button variant="icon" aria-label="Close the message" onClick={() => setOpen(false)}>
          <Icon name="close" size={20} />
        </Button>
      </span>
    </section>
  );
}
