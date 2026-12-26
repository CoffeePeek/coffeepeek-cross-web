import { z } from 'zod';
import type { AdminShopSchedule, ScheduleInterval } from '../api/admin';
import { localTimeToUtc, normalizeTime24, utcTimeToLocal } from './dayOfWeek';

// Shared helpers for the shop edit forms (moderation / published / owner).
// Everything here is pure (timezone offset is injectable) so it can be unit-tested once a runner is set up.

export const DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

// ==================== Numbers / coordinates ====================

/** '' → null, undefined → undefined. Callers must validate first (see coordinate fields) — invalid input also yields null. */
export function parseOptionalNumber(value?: string): number | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const num = Number(trimmed.replace(',', '.'));
  return Number.isFinite(num) ? num : null;
}

function coordinateField(limit: number, message: string) {
  return z
    .string()
    .optional()
    .refine((value) => {
      const trimmed = value?.trim();
      if (!trimmed) return true;
      const num = Number(trimmed.replace(',', '.'));
      return Number.isFinite(num) && Math.abs(num) <= limit;
    }, message);
}

export const latitudeField = coordinateField(90, 'Широта — число от -90 до 90');
export const longitudeField = coordinateField(180, 'Долгота — число от -180 до 180');

// ==================== Contacts ====================

/** Only http(s) — z.string().url() alone accepts javascript:, data:, etc. */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

const phoneField = z.string().optional();
const emailField = z.string().email('Некорректный email').optional().or(z.literal(''));
const websiteField = z
  .string()
  .optional()
  .refine((value) => !value?.trim() || isHttpUrl(value), 'Некорректный URL (нужен http:// или https://)');
/** Instagram may be a handle (@coffeeshop) or a link; a link must be http(s). */
const instagramField = z
  .string()
  .optional()
  .refine(
    (value) => !value?.trim() || !HAS_SCHEME.test(value.trim()) || isHttpUrl(value),
    'Ссылка должна начинаться с http:// или https://'
  );

/** Moderation form field names. */
export const moderationContactShape = {
  phone: phoneField,
  email: emailField,
  website: websiteField,
  instagram: instagramField,
};

/** Published / owner form field names. */
export const publishedContactShape = {
  phoneNumber: phoneField,
  email: emailField,
  siteLink: websiteField,
  instagramLink: instagramField,
};

// ==================== Schedules ====================

/** One backend schedule entry; dayOfWeek is the UI index (0=Mon) of the UTC day, times are UTC HH:mm. */
export interface UtcScheduleEntry {
  dayOfWeek: number;
  isClosed: boolean;
  /** Several intervals mean breaks during the day. */
  intervals: ScheduleInterval[];
}

/** All opening intervals of a day in order: the main one followed by those after breaks. */
export function scheduleIntervals(schedule: AdminShopSchedule): ScheduleInterval[] {
  return [{ openTime: schedule.openTime, closeTime: schedule.closeTime }, ...(schedule.extraIntervals ?? [])];
}

/** Returns a Russian error message if an open day has missing/invalid or overlapping intervals, else null. */
export function validateSchedules(schedules: AdminShopSchedule[]): string | null {
  for (const schedule of schedules) {
    if (schedule.isClosed) continue;
    const day = DAY_NAMES[schedule.dayOfWeek] ?? 'Расписание';
    const intervals = scheduleIntervals(schedule);
    if (intervals.some(({ openTime, closeTime }) => !normalizeTime24(openTime ?? '') || !normalizeTime24(closeTime ?? ''))) {
      return `${day}: укажите время открытия и закрытия в формате HH:mm`;
    }
    // Only the last interval may run past midnight.
    const ordered = intervals.every((interval, index) => index === 0
      || (intervals[index - 1].openTime < intervals[index - 1].closeTime && intervals[index - 1].closeTime < interval.openTime));
    if (!ordered) return `${day}: интервалы работы должны идти по порядку и не пересекаться`;
  }
  return null;
}

/**
 * Local week (UI state) → backend entries in UTC.
 * Open days are shifted to UTC (each interval's day follows its opening time); closed entries are then added only
 * for UTC days not already covered, so the backend never receives duplicate days.
 * Throws (Russian message) on invalid times or when two open days land on the same UTC day.
 */
export function schedulesToUtc(
  schedules: AdminShopSchedule[],
  offsetMinutes = new Date().getTimezoneOffset()
): UtcScheduleEntry[] {
  if (schedules.length === 0) return [];
  const invalid = validateSchedules(schedules);
  if (invalid) throw new Error(invalid);

  const byDay = new Map<number, { localDay: number; intervals: ScheduleInterval[] }>();
  for (const schedule of schedules) {
    if (schedule.isClosed) continue;
    for (const interval of scheduleIntervals(schedule)) {
      const open = localTimeToUtc(schedule.dayOfWeek, normalizeTime24(interval.openTime)!, offsetMinutes);
      const close = localTimeToUtc(schedule.dayOfWeek, normalizeTime24(interval.closeTime)!, offsetMinutes);
      const existing = byDay.get(open.dayOfWeek);
      if (existing && existing.localDay !== schedule.dayOfWeek) {
        throw new Error(
          `Два рабочих дня попадают на один день в UTC (${DAY_NAMES[open.dayOfWeek]}). Измените время открытия.`
        );
      }
      const entry = existing ?? { localDay: schedule.dayOfWeek, intervals: [] };
      entry.intervals.push({ openTime: open.time, closeTime: close.time });
      byDay.set(open.dayOfWeek, entry);
    }
  }

  return Array.from({ length: 7 }, (_, dayOfWeek) => {
    const intervals = byDay.get(dayOfWeek)?.intervals ?? [];
    return { dayOfWeek, isClosed: intervals.length === 0, intervals };
  });
}

/**
 * Backend entries (UTC) → local week. Only open days are converted; every other local day becomes closed,
 * mirroring {@link schedulesToUtc}. Returns [] when the shop has no schedule at all.
 */
export function schedulesFromUtc(
  entries: UtcScheduleEntry[],
  offsetMinutes = new Date().getTimezoneOffset()
): AdminShopSchedule[] {
  if (entries.length === 0) return [];

  const byDay = new Map<number, ScheduleInterval[]>();
  for (const entry of entries) {
    if (entry.isClosed) continue;
    for (const interval of entry.intervals) {
      const openUtc = normalizeTime24(interval.openTime ?? '');
      const closeUtc = normalizeTime24(interval.closeTime ?? '');
      if (!openUtc || !closeUtc) continue;
      const open = utcTimeToLocal(entry.dayOfWeek, openUtc, offsetMinutes);
      const close = utcTimeToLocal(entry.dayOfWeek, closeUtc, offsetMinutes);
      byDay.set(open.dayOfWeek, [...(byDay.get(open.dayOfWeek) ?? []), { openTime: open.time, closeTime: close.time }]);
    }
  }

  return Array.from({ length: 7 }, (_, dayOfWeek) => {
    const [first, ...rest] = (byDay.get(dayOfWeek) ?? []).sort((a, b) => a.openTime.localeCompare(b.openTime));
    if (!first) return { dayOfWeek, isClosed: true, openTime: '', closeTime: '' };
    return { dayOfWeek, isClosed: false, ...first, ...(rest.length ? { extraIntervals: rest } : {}) };
  });
}
