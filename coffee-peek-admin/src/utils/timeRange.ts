export const DAY_MINUTES = 24 * 60;
export type TimeRangeHandle = 'opening' | 'closing';

export function timeToMinutes(time: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function clampTimeMinute(handle: TimeRangeHandle, minute: number): number {
  const maximum = handle === 'opening' ? DAY_MINUTES - 1 : DAY_MINUTES;
  return Math.max(0, Math.min(maximum, Math.round(minute)));
}

/** Both ends of the closing timeline represent midnight in the existing API. */
export function minutesToTime(minute: number): string {
  const normalized = ((Math.round(minute) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`;
}

export function closingTimelineMinute(opening: number, closing: number, midnightPosition: 0 | 1440 | null = null): number {
  return closing === 0 ? midnightPosition ?? (opening > 0 ? DAY_MINUTES : 0) : closing;
}

/** Equal times are ambiguous in the API, so never infer a full-day interval. */
export function timeRangeSegments(opening: number, closing: number): { start: number; end: number }[] {
  if (opening === closing) return [];
  if (closing > opening) return [{ start: opening, end: closing }];
  return [{ start: opening, end: DAY_MINUTES }, { start: 0, end: closing }].filter(segment => segment.end > segment.start);
}

export function closestTimeHandle(minute: number, opening: number, closing: number, preferred: TimeRangeHandle = 'opening'): TimeRangeHandle {
  const openingDistance = Math.abs(minute - opening);
  const closingDistance = Math.abs(minute - closing);
  return openingDistance === closingDistance ? preferred : openingDistance < closingDistance ? 'opening' : 'closing';
}

export function timeMinuteFromPointer(clientX: number, left: number, width: number, handle: TimeRangeHandle): number {
  if (width <= 0) return 0;
  const minute = (clientX - left) / width * DAY_MINUTES;
  return clampTimeMinute(handle, Math.round(minute / 15) * 15);
}

export function timeMinuteFromKey(key: string, minute: number, handle: TimeRangeHandle, shift = false): number | null {
  const step = shift ? 1 : 15;
  const next = key === 'Home' ? 0
    : key === 'End' ? DAY_MINUTES
    : key === 'PageUp' ? minute + 60
    : key === 'PageDown' ? minute - 60
    : key === 'ArrowRight' || key === 'ArrowUp' ? minute + step
    : key === 'ArrowLeft' || key === 'ArrowDown' ? minute - step
    : null;
  return next === null ? null : clampTimeMinute(handle, next);
}
