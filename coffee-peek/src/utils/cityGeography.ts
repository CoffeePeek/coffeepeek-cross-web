export const DEFAULT_CITY_SLUG = 'minsk';

export interface CityCoordinates {
  center: [number, number];
  zoom: number;
}

const CITY_GEOGRAPHY: Record<string, CityCoordinates> = {
  minsk: { center: [27.5667, 53.9], zoom: 12 },
  lida: { center: [25.2997, 53.8879], zoom: 13 },
  vitebsk: { center: [30.2049, 55.1848], zoom: 13 },
  grodno: { center: [23.8258, 53.6694], zoom: 13 },
  mogilyov: { center: [30.3314, 53.8981], zoom: 13 },
  brest: { center: [23.6877, 52.0976], zoom: 13 },
  gomel: { center: [30.9754, 52.4345], zoom: 13 },
  slutsk: { center: [27.5597, 53.0274], zoom: 13 },
  moskva: { center: [37.6173, 55.7558], zoom: 11 },
};

export function getCityCenter(citySlug?: string | null): [number, number] | undefined {
  if (!citySlug) return undefined;
  const key = citySlug.trim().toLowerCase();
  return Object.hasOwn(CITY_GEOGRAPHY, key) ? CITY_GEOGRAPHY[key].center : undefined;
}

export function getCityZoom(citySlug?: string | null): number {
  if (!citySlug) return 12;
  const key = citySlug.trim().toLowerCase();
  return Object.hasOwn(CITY_GEOGRAPHY, key) ? CITY_GEOGRAPHY[key].zoom : 12;
}
