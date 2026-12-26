import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play } from '@phosphor-icons/react';
import './EndlessRow.css';

interface EndlessRowProps<T> {
  /** Names the row and its pause button. */
  label: string;
  items: T[];
  itemKey: (item: T) => string;
  /** `copy` marks the repeats that make the loop: keep their links out of the tab order. */
  render: (item: T, copy: boolean) => ReactNode;
  /** Pixels per second. */
  speed?: number;
}

/** Enough for four cards to outrun a 4K screen. */
const COPIES = 4;

/** A row that drifts sideways forever and can still be swiped. Only a finger, a wheel or keyboard focus holds it. */
export default function EndlessRow<T>({ label, items, itemKey, render, speed = 28 }: EndlessRowProps<T>) {
  const row = useRef<HTMLUListElement>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true);
  }, []);

  useEffect(() => {
    const element = row.current;
    if (!element) return;
    const loopLength = () => {
      const next = element.children[items.length] as HTMLElement | undefined;
      return next ? next.offsetLeft - (element.children[0] as HTMLElement).offsetLeft : 0;
    };
    const wrap = () => {
      const length = loopLength();
      if (length && element.scrollLeft >= length) element.scrollLeft -= length;
    };
    element.addEventListener('scroll', wrap, { passive: true });
    if (paused) return () => element.removeEventListener('scroll', wrap);

    let frame = 0;
    let last = 0;
    let position = element.scrollLeft;
    let restUntil = 0;
    const hold = () => { restUntil = Infinity; };
    const release = () => { restUntil = performance.now() + 800; };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const elapsed = Math.min(now - last, 50);
      last = now;
      // Someone else moved the row (a swipe, the wrap above): continue from there.
      if (Math.abs(element.scrollLeft - position) > 2) position = element.scrollLeft;
      if (now < restUntil || element.querySelector(':focus-visible')) return;
      position += speed * elapsed / 1000;
      element.scrollLeft = position;
    };
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) frame = requestAnimationFrame(tick);
    });
    observer.observe(element);
    element.addEventListener('touchstart', hold, { passive: true });
    element.addEventListener('touchend', release, { passive: true });
    element.addEventListener('touchcancel', release, { passive: true });
    element.addEventListener('wheel', release, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      element.removeEventListener('scroll', wrap);
      element.removeEventListener('touchstart', hold);
      element.removeEventListener('touchend', release);
      element.removeEventListener('touchcancel', release);
      element.removeEventListener('wheel', release);
    };
  }, [items.length, paused, speed]);

  return <div className="endless-row">
    <ul ref={row} aria-label={label}>
      {Array.from({ length: COPIES }, (_, copy) => items.map(item =>
        <li key={`${copy}-${itemKey(item)}`} aria-hidden={copy > 0 || undefined}>{render(item, copy > 0)}</li>))}
    </ul>
    <button type="button" onClick={() => setPaused(value => !value)} aria-label={`${paused ? 'Включить' : 'Остановить'} движение: ${label}`}>
      {paused ? <Play size={16} weight="fill" /> : <Pause size={16} weight="fill" />}
    </button>
  </div>;
}
