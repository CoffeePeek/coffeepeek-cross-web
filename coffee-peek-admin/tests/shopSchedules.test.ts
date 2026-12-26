jest.mock('../src/api/core/apiConfig', () => ({ API_BASE_URL: '', API_ENDPOINTS: {} }));

import { mapPublishedSchedules, toPublishedApiSchedules } from '../src/api/admin/shops';
import { schedulesFromUtc, schedulesToUtc, validateSchedules } from '../src/utils/shopForm';

const MINSK = -180; // UTC+3, as Date#getTimezoneOffset reports it
const day = (dayOfWeek: number, ...intervals: [string, string][]) => ({
  dayOfWeek, isClosed: false, intervals: intervals.map(([openTime, closeTime]) => ({ openTime, closeTime })),
});

test('a lunch break survives loading and saving a shop', () => {
  const stored = [day(0, ['06:00', '10:00'], ['11:00', '17:00']), day(5, ['07:00', '15:00'])];
  const local = schedulesFromUtc(stored, MINSK);
  expect(local[0]).toEqual({
    dayOfWeek: 0, isClosed: false, openTime: '09:00', closeTime: '13:00',
    extraIntervals: [{ openTime: '14:00', closeTime: '20:00' }],
  });
  expect(local[5].extraIntervals).toBeUndefined();
  expect(schedulesToUtc(local, MINSK).filter((entry) => !entry.isClosed)).toEqual(stored);
});

test('API payloads round-trip every interval', () => {
  const api = [{
    dayOfWeek: 'Wednesday', isClosed: false,
    intervals: [{ openTime: '08:00:00', closeTime: '12:00:00' }, { openTime: '13:00:00', closeTime: '19:30:00' }],
  }];
  expect(toPublishedApiSchedules(mapPublishedSchedules(api)).filter((entry) => !entry.isClosed)).toEqual(api);
});

test('intervals out of order, overlapping or incomplete are rejected with the day name', () => {
  const week = (second: [string, string]) => [{
    dayOfWeek: 1, openTime: '09:00', closeTime: '13:00', extraIntervals: [{ openTime: second[0], closeTime: second[1] }],
  }];
  expect(validateSchedules(week(['14:00', '20:00']))).toBeNull();
  expect(validateSchedules(week(['20:00', '02:00']))).toBeNull(); // the last interval may run past midnight
  expect(validateSchedules(week(['12:00', '20:00']))).toContain('Вторник');
  expect(validateSchedules(week(['', '']))).toContain('Вторник');
  expect(validateSchedules([{ dayOfWeek: 1, openTime: '18:00', closeTime: '02:00' }])).toBeNull();
});

test('two local days on one UTC day are still refused instead of merged', () => {
  expect(() => schedulesToUtc([
    { dayOfWeek: 0, openTime: '08:00', closeTime: '12:00' },
    { dayOfWeek: 1, openTime: '01:00', closeTime: '02:00' },
  ], MINSK)).toThrow('Два рабочих дня');
});
