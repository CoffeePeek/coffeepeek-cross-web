import { useCallback, useEffect, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';

interface Drag {
  id: string;
  pointerId: number;
  handle: HTMLButtonElement;
  startX: number;
  startY: number;
  y: number;
  active: boolean;
  to: number;
}
interface Position {
  id: string;
  to: number;
  beforeId?: string;
}

/** Captures the handle, leaving form fields and ordinary touch scrolling alone. */
export function usePointerReorder(ids: string[], onMove: (from: number, to: number) => void, disabled: boolean) {
  const listRef = useRef<HTMLOListElement>(null);
  const latest = useRef({ ids, onMove, disabled });
  latest.current = { ids, onMove, disabled };
  const pointer = useRef<Drag | null>(null);
  const frame = useRef<number | undefined>(undefined);
  const [position, setPosition] = useState<Position>();

  const clearPointer = useCallback(() => {
    const drag = pointer.current;
    pointer.current = null;
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = undefined;
    if (drag?.handle.hasPointerCapture(drag.pointerId)) drag.handle.releasePointerCapture(drag.pointerId);
  }, []);
  const cancel = useCallback(() => {
    clearPointer();
    setPosition(undefined);
  }, [clearPointer]);

  const updatePosition = useCallback(() => {
    const drag = pointer.current;
    if (!drag?.active || !listRef.current) return;
    const rows = [...listRef.current.querySelectorAll<HTMLElement>('[data-reorder-id]')]
      .filter(row => row.dataset.reorderId !== drag.id);
    const next = rows.findIndex(row => {
      const bounds = row.getBoundingClientRect();
      return drag.y < bounds.top + bounds.height / 2;
    });
    drag.to = next < 0 ? rows.length : next;
    const beforeId = rows[drag.to]?.dataset.reorderId;
    setPosition(previous => previous?.id === drag.id && previous.to === drag.to && previous.beforeId === beforeId
      ? previous : { id: drag.id, to: drag.to, beforeId });
  }, []);

  const scroll = useCallback(function tick() {
    const drag = pointer.current;
    if (!drag?.active) return;
    let container = listRef.current?.parentElement;
    while (container && container !== document.body) {
      if (/(auto|scroll)/.test(getComputedStyle(container).overflowY) && container.scrollHeight > container.clientHeight) {
        const bounds = container.getBoundingClientRect();
        const edge = 56;
        const delta = drag.y < bounds.top + edge ? -Math.min(18, (bounds.top + edge - drag.y) / 3)
          : drag.y > bounds.bottom - edge ? Math.min(18, (drag.y - bounds.bottom + edge) / 3) : 0;
        if (delta) {
          container.scrollTop += delta;
          updatePosition();
        }
        break;
      }
      container = container.parentElement;
    }
    frame.current = requestAnimationFrame(tick);
  }, [updatePosition]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && pointer.current) {
        event.preventDefault();
        cancel();
      }
    };
    window.addEventListener('keydown', keydown);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('blur', cancel);
      clearPointer();
    };
  }, [cancel, clearPointer]);
  useEffect(() => { if (disabled) cancel(); }, [disabled, cancel]);

  function start(event: ReactPointerEvent<HTMLButtonElement>, id: string) {
    if (latest.current.disabled || event.button !== 0 || !event.isPrimary || pointer.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = { id, pointerId: event.pointerId, handle: event.currentTarget, startX: event.clientX,
      startY: event.clientY, y: event.clientY, active: false, to: latest.current.ids.indexOf(id) };
  }
  function move(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = pointer.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    drag.y = event.clientY;
    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
      drag.active = true;
      frame.current = requestAnimationFrame(scroll);
    }
    event.preventDefault();
    updatePosition();
  }
  function finish(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = pointer.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const from = latest.current.ids.indexOf(drag.id);
    cancel();
    if (drag.active && !latest.current.disabled && from >= 0) latest.current.onMove(from, drag.to);
  }

  return {
    listRef, position,
    handleProps: (id: string) => ({
      onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => start(event, id),
      onPointerMove: move,
      onPointerUp: finish,
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
      onDragStart: (event: DragEvent<HTMLButtonElement>) => event.preventDefault(),
    }),
  };
}
