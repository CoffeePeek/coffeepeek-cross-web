import { DEFAULT_CITY_SLUG, getCityCenter, getCityZoom } from '../src/utils/cityGeography';

test('returns verified center coordinates and zoom for known cities', () => {
  expect(DEFAULT_CITY_SLUG).toBe('minsk');
  expect(getCityCenter('minsk')).toEqual([27.5667, 53.9]);
  expect(getCityCenter('GRODNO')).toEqual([23.8258, 53.6694]);
  expect(getCityZoom('minsk')).toBe(12);
  expect(getCityZoom('brest')).toBe(13);
});

test('returns undefined center and fallback zoom for unknown or prototype keys', () => {
  expect(getCityCenter('unknown-city')).toBeUndefined();
  expect(getCityCenter('toString')).toBeUndefined();
  expect(getCityZoom('unknown-city')).toBe(12);
});
