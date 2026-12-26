export const COFFEE_WAVES = [1, 2, 3, 4] as const;
export type CoffeeWave = typeof COFFEE_WAVES[number];

const COFFEE_WAVE_ROMAN: Record<CoffeeWave, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
};

export function normalizeCoffeeWave(value: unknown): CoffeeWave | null {
  return COFFEE_WAVES.find(wave => wave === value) ?? null;
}

export function getCoffeeWaveLabel(value: unknown): string | null {
  const wave = normalizeCoffeeWave(value);
  return wave === null ? null : `${wave}-я волна`;
}

export function getCoffeeWaveRoman(value: unknown): string | null {
  const wave = normalizeCoffeeWave(value);
  return wave === null ? null : COFFEE_WAVE_ROMAN[wave];
}
