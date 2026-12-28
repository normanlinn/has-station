'use client';

import { useEffect } from 'react';

/** Lets the card and the scenery follow the mouse a little. The card lies flat while someone is typing. */
export function MouseDepth() {
  useEffect(() => {
    const mouse = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 761px)');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const root = document.documentElement;
    let frame = 0;

    const look = (x: number, y: number) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        root.style.setProperty('--look-x', x.toFixed(3));
        root.style.setProperty('--look-y', y.toFixed(3));
      });
    };
    const typing = () => document.activeElement instanceof HTMLInputElement;
    const move = (event: PointerEvent) => {
      if (!mouse.matches || calm.matches || typing()) return;
      look((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
    };
    const focus = () => {
      if (typing()) look(0, 0);
    };
    const leave = () => look(0, 0);

    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('focusin', focus);
    root.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('focusin', focus);
      root.removeEventListener('pointerleave', leave);
      root.style.removeProperty('--look-x');
      root.style.removeProperty('--look-y');
    };
  }, []);

  return null;
}
