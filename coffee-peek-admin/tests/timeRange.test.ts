import {
  clampTimeMinute, closestTimeHandle, closingTimelineMinute, minutesToTime,
  timeMinuteFromKey, timeMinuteFromPointer, timeRangeSegments, timeToMinutes,
} from '../src/utils/timeRange';

test('preserves arbitrary minute precision and accepts only valid API clock values', () => {
  expect(timeToMinutes('08:17')).toBe(497);
  expect(timeToMinutes(' 22:43 ')).toBe(1363);
  expect(minutesToTime(497)).toBe('08:17');
  for (const invalid of ['', '24:00', '08:60', '9:00', '12:00:00']) expect(timeToMinutes(invalid)).toBeNull();
});

test('midnight timeline endpoints share API00:00 without inferring equal-time full days', () => {
  expect(minutesToTime(1440)).toBe('00:00');
  expect(minutesToTime(0)).toBe('00:00');
  expect(closingTimelineMinute(480, 0)).toBe(1440);
  expect(closingTimelineMinute(0, 0)).toBe(0);
  expect(closingTimelineMinute(480, 0, 0)).toBe(0);
  expect(closingTimelineMinute(0, 0, 1440)).toBe(1440);
  expect(timeRangeSegments(0, 0)).toEqual([]);
  expect(timeRangeSegments(480, 480)).toEqual([]);
  expect(clampTimeMinute('opening', 1440)).toBe(1439);
  expect(clampTimeMinute('closing', 1440)).toBe(1440);
});

test('daytime and overnight selections retain independent opening and closing values', () => {
  expect(timeRangeSegments(480, 1320)).toEqual([{ start: 480, end: 1320 }]);
  expect(timeRangeSegments(1320, 120)).toEqual([{ start: 1320, end: 1440 }, { start: 0, end: 120 }]);
  expect(timeRangeSegments(480, 0)).toEqual([{ start: 480, end: 1440 }]);
});

test('track clicks use the nearer thumb and dragging snaps to quarter hours within clock bounds', () => {
  expect(closestTimeHandle(500, 480, 1320)).toBe('opening');
  expect(closestTimeHandle(1200, 480, 1320)).toBe('closing');
  expect(closestTimeHandle(900, 480, 1320, 'closing')).toBe('closing');
  expect(timeMinuteFromPointer(268, 100, 480, 'opening')).toBe(510);
  expect(timeMinuteFromPointer(900, 100, 480, 'opening')).toBe(1439);
  expect(timeMinuteFromPointer(900, 100, 480, 'closing')).toBe(1440);
  expect(timeMinuteFromPointer(0, 100, 480, 'opening')).toBe(0);
});

test('keyboard editing supports coarse and exact changes plus all endpoints', () => {
  expect(timeMinuteFromKey('ArrowRight', 497, 'opening')).toBe(512);
  expect(timeMinuteFromKey('ArrowLeft', 497, 'opening', true)).toBe(496);
  expect(timeMinuteFromKey('PageUp', 497, 'opening')).toBe(557);
  expect(timeMinuteFromKey('PageDown', 497, 'opening')).toBe(437);
  expect(timeMinuteFromKey('Home', 497, 'closing')).toBe(0);
  expect(timeMinuteFromKey('End', 497, 'closing')).toBe(1440);
  expect(timeMinuteFromKey('End', 497, 'opening')).toBe(1439);
  expect(timeMinuteFromKey('Enter', 497, 'opening')).toBeNull();
});
