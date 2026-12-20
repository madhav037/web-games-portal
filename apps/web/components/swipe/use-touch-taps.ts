import { type RefObject, useEffect } from 'react';

const tapSlop = 8;
const nativeClickWindowMs = 600;

export function useTouchTaps(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const target = root.current;
    if (!target) return;
    let pressed: { control: HTMLElement; x: number; y: number } | null = null;
    let tappedAt = -Infinity;
    let replaying = false;

    const down = (event: PointerEvent) => {
      const control =
        event.target instanceof Element ? event.target.closest<HTMLElement>('button, a') : null;
      pressed =
        event.pointerType === 'touch' && control
          ? { control, x: event.clientX, y: event.clientY }
          : null;
    };

    const up = (event: PointerEvent) => {
      const tap = pressed;
      pressed = null;
      if (!tap || event.pointerType !== 'touch') return;
      if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > tapSlop) return;
      tappedAt = event.timeStamp;
      replaying = true;
      tap.control.click();
      replaying = false;
    };

    const click = (event: MouseEvent) => {
      if (replaying || event.detail === 0) return;
      if (event.timeStamp - tappedAt > nativeClickWindowMs) return;
      event.stopPropagation();
      event.preventDefault();
    };

    target.addEventListener('pointerdown', down, true);
    target.addEventListener('pointerup', up, true);
    target.addEventListener('click', click, true);
    return () => {
      target.removeEventListener('pointerdown', down, true);
      target.removeEventListener('pointerup', up, true);
      target.removeEventListener('click', click, true);
    };
  }, [root]);
}
