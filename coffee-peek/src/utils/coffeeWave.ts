export const COFFEE_WAVES = [1, 2, 3, 4] as const;
export type CoffeeWave = typeof COFFEE_WAVES[number];

export function normalizeCoffeeWave(value: unknown): CoffeeWave | null {
  return COFFEE_WAVES.find(wave => wave === value) ?? null;
}

export function getCoffeeWaveLabel(value: unknown): string | null {
  const wave = normalizeCoffeeWave(value);
  return wave === null ? null : `${wave}-я волна`;
}
