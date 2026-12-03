import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  DAY_MINUTES, closestTimeHandle, closingTimelineMinute, minutesToTime,
  timeMinuteFromKey, timeMinuteFromPointer, timeRangeSegments, timeToMinutes,
  type TimeRangeHandle,
} from '../../utils/timeRange';

interface TimeRangeSliderProps {
  openTime: string;
  closeTime: string;
  dayLabel: string;
  disabled?: boolean;
  onChange: (times: { openTime: string; closeTime: string }) => void;
}

/** One 24-hour track; opening and closing stay independent for overnight hours. */
export function TimeRangeSlider({ openTime, closeTime, dayLabel, disabled = false, onChange }: TimeRangeSliderProps) {
  const id = useId();
  const track = useRef<HTMLDivElement>(null);
  const handles = useRef<Partial<Record<TimeRangeHandle, HTMLDivElement | null>>>({});
  const drag = useRef<{ handle: TimeRangeHandle; pointerId: number; startX: number; startY: number; offsetX: number; moved: boolean; touchTrack: boolean } | null>(null);
  const preferred = useRef<TimeRangeHandle>('opening');
  const [midnightPosition, setMidnightPosition] = useState<0 | 1440 | null>(null);
  const [active, setActive] = useState<TimeRangeHandle | null>(null);
  const rawOpening = timeToMinutes(openTime);
  const rawClosing = timeToMinutes(closeTime);
  const opening = rawOpening ?? 8 * 60;
  const closing = closingTimelineMinute(opening, rawClosing ?? 22 * 60, midnightPosition);
  const valid = rawOpening !== null && rawClosing !== null;
  const equal = valid && rawOpening === rawClosing;
  const overnight = valid && rawClosing < rawOpening;
  const segments = valid ? timeRangeSegments(rawOpening, rawClosing) : [];
  // Separate nearby hit targets vertically; neither thumb becomes covered by the other.
  const nearby = Math.abs(opening - closing) < 180;

  const update = (handle: TimeRangeHandle, minute: number) => {
    if (disabled) return;
    preferred.current = handle;
    if (handle === 'closing') setMidnightPosition(minute === 0 ? 0 : minute === DAY_MINUTES ? 1440 : null);
    onChange({
      openTime: handle === 'opening' ? minutesToTime(minute) : openTime,
      closeTime: handle === 'closing' ? minutesToTime(minute) : closeTime,
    });
  };

  const begin = (handle: TimeRangeHandle, event: PointerEvent<HTMLDivElement>, jump = false) => {
    if (disabled || event.button !== 0 || drag.current) return;
    event.preventDefault();
    event.stopPropagation();
    const bounds = track.current?.getBoundingClientRect();
    const minute = handle === 'opening' ? opening : closing;
    const offsetX = !jump && bounds ? event.clientX - (bounds.left + minute / DAY_MINUTES * bounds.width) : 0;
    const touchTrack = jump && event.pointerType === 'touch';
    drag.current = { handle, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, offsetX, moved: jump && !touchTrack, touchTrack };
    preferred.current = handle;
    setActive(handle);
    handles.current[handle]?.focus({ preventScroll: true });
    track.current?.setPointerCapture(event.pointerId);
    if (jump && !touchTrack && bounds) update(handle, timeMinuteFromPointer(event.clientX, bounds.left, bounds.width, handle));
  };

  const finish = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    if (drag.current.touchTrack && !drag.current.moved && event.type === 'pointerup') {
      const bounds = track.current?.getBoundingClientRect();
      if (bounds) update(drag.current.handle, timeMinuteFromPointer(event.clientX, bounds.left, bounds.width, drag.current.handle));
    }
    drag.current = null;
    setActive(null);
    if (track.current?.hasPointerCapture(event.pointerId)) track.current.releasePointerCapture(event.pointerId);
  };

  const keyDown = (handle: TimeRangeHandle, minute: number, event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || event.altKey || event.ctrlKey || event.metaKey) return;
    const next = timeMinuteFromKey(event.key, minute, handle, event.shiftKey);
    if (next === null) return;
    event.preventDefault();
    update(handle, next);
  };

  return <div className={disabled ? 'min-w-0 opacity-50' : 'min-w-0'}>
    <p id={`${id}-hint`} className="sr-only">Стрелки — 15 минут, Shift и стрелка — 1 минута. Page Up и Page Down — 1 час.</p>
    <div ref={track} data-time-range-track="" className={`relative mx-3 touch-pan-y select-none ${nearby ? 'h-22' : 'h-11'} ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
      onPointerDown={event => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const minute = (event.clientX - bounds.left) / bounds.width * DAY_MINUTES;
        begin(closestTimeHandle(minute, opening, closing, preferred.current), event, true);
      }}
      onPointerMove={event => {
        if (!drag.current || drag.current.pointerId !== event.pointerId || disabled) return;
        if (drag.current.touchTrack && !drag.current.moved) {
          const horizontal = Math.abs(event.clientX - drag.current.startX);
          if (horizontal < 6 || horizontal <= Math.abs(event.clientY - drag.current.startY)) return;
        }
        if (!drag.current.moved && Math.abs(event.clientX - drag.current.startX) < 1) return;
        drag.current.moved = true;
        const bounds = event.currentTarget.getBoundingClientRect();
        update(drag.current.handle, timeMinuteFromPointer(event.clientX - drag.current.offsetX, bounds.left, bounds.width, drag.current.handle));
      }}
      onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={event => {
        if (drag.current?.pointerId === event.pointerId) { drag.current = null; setActive(null); }
      }}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-stone-300 dark:bg-stone-600" />
      {segments.map(segment => <div key={`${segment.start}-${segment.end}`} aria-hidden
        className="pointer-events-none absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-primary"
        style={{ left: `${segment.start / DAY_MINUTES * 100}%`, width: `${(segment.end - segment.start) / DAY_MINUTES * 100}%` }} />)}
      {(['opening', 'closing'] as const).map(handle => {
        const minute = handle === 'opening' ? opening : closing;
        const label = handle === 'opening' ? 'Время открытия' : 'Время закрытия';
        const valueText = !valid ? 'Укажите время в формате HH:mm'
          : handle === 'closing' && minute === DAY_MINUTES ? '00:00 следующего дня'
          : `${minutesToTime(minute)}${handle === 'closing' && overnight ? ' следующего дня' : ''}`;
        return <div key={handle} ref={element => { handles.current[handle] = element; }}
          role="slider" tabIndex={disabled ? -1 : 0} aria-label={`${label}, ${dayLabel}`}
          aria-orientation="horizontal" aria-valuemin={0} aria-valuemax={handle === 'opening' ? DAY_MINUTES - 1 : DAY_MINUTES}
          aria-valuenow={minute} aria-valuetext={valueText} aria-disabled={disabled} aria-describedby={`${id}-hint`}
          data-time-range-handle={handle}
          className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${disabled ? 'touch-pan-y cursor-not-allowed' : 'touch-none cursor-grab active:cursor-grabbing'}`}
          style={{ left: `${minute / DAY_MINUTES * 100}%`, top: nearby ? handle === 'opening' ? '25%' : '75%' : '50%', zIndex: active === handle ? 3 : 2 }}
          onFocus={() => { preferred.current = handle; }}
          onPointerDown={event => begin(handle, event)}
          onKeyDown={event => keyDown(handle, minute, event)}>
          {nearby && <span aria-hidden className="pointer-events-none absolute left-1/2 w-px bg-primary" style={{ height: 22, top: handle === 'opening' ? '50%' : 0 }} />}
          <span aria-hidden className={`relative h-5 w-5 border-2 border-primary shadow-sm ${handle === 'opening' ? 'rounded-full bg-white dark:bg-surface-dark' : 'rounded-md bg-primary'}`} />
        </div>;
      })}
    </div>
    <div aria-hidden className="mx-3 flex justify-between text-[10px] tabular-nums text-text-muted"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
    {(equal || overnight) && <p className="mt-1 text-xs text-text-muted">{equal ? 'Открытие и закрытие совпадают' : 'Закрытие на следующий день'}</p>}
  </div>;
}
