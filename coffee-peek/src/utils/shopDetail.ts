import type { DetailedCoffeeShop } from '../api/coffeeshop';
import { getShopUtcOffsetMinutes } from '../seo/shopMetadata.mjs';
import { formatDayOfWeekShort, toLocalSchedules } from './shopUtils';

export function getShopMapLinks(shop: Pick<DetailedCoffeeShop, 'location' | 'name'>) {
  const { latitude, longitude } = shop.location ?? {};
  const hasCoordinates = typeof latitude === 'number' && Number.isFinite(latitude) && Math.abs(latitude) <= 90
    && typeof longitude === 'number' && Number.isFinite(longitude) && Math.abs(longitude) <= 180;
  const query = hasCoordinates ? `${latitude},${longitude}` : shop.location?.address?.trim() || shop.name;
  return {
    hasCoordinates,
    map: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
    directions: hasCoordinates
      ? `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
  };
}

export function shopTypeLabel(type?: string) {
  switch (type?.toLowerCase()) {
    case 'specialty': return 'Спешелти';
    case 'coffeebar': return 'Кофейня';
    case 'cafe': return 'Кафе';
    default: return '';
  }
}

export function checkInCountLabel(count: number) {
  const last = count % 10, lastTwo = count % 100;
  return `${count} ${lastTwo >= 11 && lastTwo <= 14 ? 'чекинов' : last === 1 ? 'чекин' : last >= 2 && last <= 4 ? 'чекина' : 'чекинов'}`;
}

const minute = (time?: string) => {
  const match = time?.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

/** Schedules reaching the view are normalized to Monday-first UTC intervals. */
export function getShopSchedule(shop: DetailedCoffeeShop, now = Date.now()) {
  const offset = getShopUtcOffsetMinutes(shop) ?? -new Date(now).getTimezoneOffset();
  const localNow = new Date(now + offset * 60_000);
  const currentDay = (localNow.getUTCDay() + 6) % 7;
  const currentMinute = currentDay * 1440 + localNow.getUTCHours() * 60 + localNow.getUTCMinutes();
  const closedDays = shop.closedScheduleDays ?? [];
  const schedules = toLocalSchedules(shop.schedules, -offset)
    .filter(schedule => minute(schedule.openTime) !== null && minute(schedule.closeTime) !== null)
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.openTime!.localeCompare(b.openTime!));
  let next: { delta: number; time: string; day: number } | undefined;
  for (const schedule of schedules) {
    const opens = minute(schedule.openTime)!;
    const closes = minute(schedule.closeTime)!;
    const start = schedule.dayOfWeek * 1440 + opens;
    const elapsed = (currentMinute - start + 10080) % 10080;
    const duration = (closes - opens + 1440) % 1440 || 1440;
    if (elapsed < duration) return { schedules, closedDays, currentDay, isOpen: true, label: `Открыто до ${schedule.closeTime}` };
    const delta = (start - currentMinute + 10080) % 10080;
    if (!next || delta < next.delta) next = { delta, time: schedule.openTime!, day: schedule.dayOfWeek };
  }
  if (next) {
    const dayOffset = Math.floor((currentMinute + next.delta) / 1440) - currentDay;
    const when = dayOffset === 0 ? 'сегодня' : dayOffset === 1 ? 'завтра' : `в ${formatDayOfWeekShort(next.day)}`;
    return { schedules, closedDays, currentDay, isOpen: false, label: `Откроется ${when} в ${next.time}` };
  }
  if (closedDays.includes(currentDay)) return { schedules, closedDays, currentDay, isOpen: false, label: 'Сегодня закрыто' };
  return { schedules, closedDays, currentDay, isOpen: shop.isOpen ?? undefined, label: shop.isOpen === true ? 'Открыто' : shop.isOpen === false ? 'Закрыто' : 'Часы не указаны' };
}
