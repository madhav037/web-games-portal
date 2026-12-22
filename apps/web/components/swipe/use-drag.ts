import { type RefObject, useEffect, useRef } from 'react';

export interface DragHandlers {
  onTap?: (event: PointerEvent) => void;
  onVertical?: (dy: number) => void;
  onVerticalEnd?: (dy: number, fast: boolean) => void;
  onSideways?: (x: number, done: boolean) => void;
}

type Gesture = {
  id: number;
  x0: number;
  y0: number;
  t0: number;
  dy: number;
  way: 'none' | 'vertical' | 'sideways';
};

const tapSlop = 8;
const sidewaysSlop = 10;
const flickSpeed = 0.45;
const flickDistance = 24;
const clickAfterDragMs = 60;

const ownGesture = (target: EventTarget | null) =>
  !(
    target instanceof Element && target.closest('dialog, [role="dialog"], input, textarea, select')
  );

function swallowNextClick() {
  const swallow = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(
    () => window.removeEventListener('click', swallow, { capture: true }),
    clickAfterDragMs,
  );
}

export function useDrag(element: RefObject<HTMLElement | null>, handlers: DragHandlers): void {
  const latest = useRef(handlers);

  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    const target = element.current;
    if (!target) return;
    let gesture: Gesture | null = null;

    const down = (event: PointerEvent) => {
      if (gesture || event.button !== 0 || !ownGesture(event.target)) return;
      gesture = {
        id: event.pointerId,
        x0: event.clientX,
        y0: event.clientY,
        t0: event.timeStamp,
        dy: 0,
        way: 'none',
      };
    };

    const move = (event: PointerEvent) => {
      if (!gesture || event.pointerId !== gesture.id) return;
      const dx = event.clientX - gesture.x0;
      gesture.dy = event.clientY - gesture.y0;
      const { onSideways, onVertical } = latest.current;
      if (gesture.way === 'none') {
        if (onSideways && Math.abs(dx) > sidewaysSlop && Math.abs(dx) > Math.abs(gesture.dy)) {
          gesture.way = 'sideways';
        } else if (Math.abs(gesture.dy) > tapSlop) {
          gesture.way = 'vertical';
        }
        if (gesture.way !== 'none' && target.isConnected) target.setPointerCapture(gesture.id);
      }
      if (gesture.way === 'sideways') onSideways?.(event.clientX, false);
      if (gesture.way === 'vertical') onVertical?.(gesture.dy);
    };

    const up = (event: PointerEvent) => {
      if (!gesture || event.pointerId !== gesture.id) return;
      const { way, dy, t0, x0 } = gesture;
      gesture = null;
      const { onTap, onSideways, onVerticalEnd } = latest.current;
      const released = event.type === 'pointerup';
      if (way === 'none') {
        if (released && Math.abs(event.clientX - x0) <= tapSlop) onTap?.(event);
        return;
      }
      swallowNextClick();
      if (way === 'sideways') return onSideways?.(event.clientX, true);
      const fast =
        Math.abs(dy) / Math.max(1, event.timeStamp - t0) > flickSpeed &&
        Math.abs(dy) > flickDistance;
      onVerticalEnd?.(released ? dy : 0, released && fast);
    };

    target.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      target.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [element]);
}
