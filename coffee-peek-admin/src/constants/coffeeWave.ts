export type CoffeeWave = 1 | 2 | 3 | 4;

export const COFFEE_WAVE_OPTIONS = ([1, 2, 3, 4] as const).map(value => ({
  value: String(value),
  label: `${value}-я волна`,
}));

export const COFFEE_WAVE_FORM_VALUES = ['', '1', '2', '3', '4'] as const;

export function parseCoffeeWave(value: unknown): CoffeeWave | null {
  return value === 1 || value === 2 || value === 3 || value === 4 ? value : null;
}

export function coffeeWaveFromSelect(value: string): CoffeeWave | null {
  return value === '' ? null : parseCoffeeWave(Number(value));
}

export function coffeeWaveLabel(value: CoffeeWave | null | undefined): string {
  return value == null ? '—' : `${value}-я волна`;
}
