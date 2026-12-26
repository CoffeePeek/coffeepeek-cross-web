/**
 * Общие токены coffeepeek. для сайта, Android и iOS: правила в docs/SHARED-DESIGN-SYSTEM.md.
 * npm run design:sync создаёт из этого файла tokens.css (сайт), tokens.json (мобильные приложения) и таблицы в DESIGN-SYSTEM.md.
 */

export const name = 'coffeepeek.';

/** Сайт только тёмный. */
export const dark = {
  background: '#1A1412',
  surface: '#2D241F',
  border: '#3D2F28',
  text: '#FFFFFF',
  textSecondary: '#A39E93',
  accent: '#FACC15',
  accentPressed: '#EAB308',
  accentText: '#FACC15',
  onAccent: '#1A1412',
  success: '#22C55E',
  successText: '#22C55E',
  error: '#FCA5A5',
  danger: '#B91C1C',
  onDanger: '#FFFFFF',
  photoBadge: '#000000AD',
  onPhoto: '#FFFFFF',
} as const;

/** Светлая тема есть только в приложениях. Золотой текст на светлом не читается, поэтому accentText темнее. */
export const light: Record<keyof typeof dark, string> = {
  background: '#FAFAF9',
  surface: '#FFFFFF',
  border: '#E7E5E4',
  text: '#1C1917',
  textSecondary: '#6B655F',
  accent: '#FACC15',
  accentPressed: '#EAB308',
  accentText: '#8C5A00',
  onAccent: '#1A1412',
  success: '#22C55E',
  successText: '#166534',
  error: '#B91C1C',
  danger: '#B91C1C',
  onDanger: '#FFFFFF',
  photoBadge: '#000000AD',
  onPhoto: '#FFFFFF',
};

export const fontFamily = 'Manrope';

/** Размер, высота строки и вес. Мельче small текста не бывает. */
export const text = {
  title1: { size: 34, lineHeight: 41, weight: 700 },
  title2: { size: 28, lineHeight: 34, weight: 700 },
  title3: { size: 22, lineHeight: 28, weight: 700 },
  headline: { size: 17, lineHeight: 22, weight: 600 },
  body: { size: 17, lineHeight: 24, weight: 400 },
  callout: { size: 15, lineHeight: 20, weight: 400 },
  caption: { size: 13, lineHeight: 18, weight: 400 },
  small: { size: 12, lineHeight: 16, weight: 500 },
} as const;

export const spacing = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

/** Кнопки, поля и фильтры — капсулы: pill. */
export const radius = {
  badge: 8,
  photo: 12,
  block: 16,
  card: 24,
  pill: 999,
} as const;

export const size = {
  control: 48,
  touchTarget: 44,
  touchTargetAndroid: 48,
} as const;

/** Есть только на сайте. */
export const web = {
  display: { size: 'clamp(34px, 5.4vw, 68px)', weight: 800 },
  shadowCard: '0 3px 14px rgba(0,0,0,.08)',
  shadowCardHover: '0 12px 32px rgba(0,0,0,.22)',
} as const;

export const tokens = { name, dark, light, fontFamily, text, spacing, radius, size, web } as const;

export type DesignTokens = typeof tokens;
