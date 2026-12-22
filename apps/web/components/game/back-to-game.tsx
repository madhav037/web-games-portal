'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { Button } from '../ui/button';
import { useGameSession } from './game-session';

export function BackToGame({ icon }: { icon: ReactNode }) {
  const { stage } = useGameSession();
  const [stageAbove, setStageAbove] = useState(false);
  const [footerShown, setFooterShown] = useState(false);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const footer = document.querySelector('body > footer');
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === element) {
          setStageAbove(!entry.isIntersecting && entry.boundingClientRect.top < 0);
        } else {
          setFooterShown(entry.isIntersecting);
        }
      }
    });
    observer.observe(element);
    if (footer) observer.observe(footer);
    return () => observer.disconnect();
  }, [stage]);

  if (!stageAbove || footerShown) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center *:pointer-events-auto motion-safe:animate-sheet-up">
      <Button
        variant="ink"
        onClick={() =>
          stage.current?.scrollIntoView({
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
            block: 'center',
          })
        }
      >
        {icon}
        Back to game
      </Button>
    </div>
  );
}
