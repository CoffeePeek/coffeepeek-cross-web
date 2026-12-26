/**
 * Классы Tailwind из токенов дизайн-системы
 */

import { brand, dark as colors } from '../design-system/tokens';

/**
 * Конвертирует hex цвет в Tailwind класс
 */
const hexToTailwind = (hex: string, prefix: string = 'bg'): string => {
  return `${prefix}-[${hex}]`;
};

/**
 * Конвертирует hex цвет в Tailwind класс для текста
 */
const hexToTextTailwind = (hex: string): string => {
  return `text-[${hex}]`;
};

/**
 * Конвертирует hex цвет в Tailwind класс для границы
 */
const hexToBorderTailwind = (hex: string): string => {
  return `border-[${hex}]`;
};

export const themeClasses = {
  // Backgrounds
  bg: {
    primary: hexToTailwind(colors.background),
    secondary: hexToTailwind(colors.surface),
    tertiary: hexToTailwind(colors.border),
    card: hexToTailwind(colors.card),
    cardTransparent: `${hexToTailwind(colors.background)}/90`,
    cardBackdrop: `${hexToTailwind(colors.surface)}/60`,
    input: hexToTailwind(colors.input),
    badge: hexToTailwind(colors.badge),
    surface: hexToTailwind(colors.surfaceAlt),
  },
  // Text
  text: {
    primary: hexToTextTailwind(colors.textPrimary),
    secondary: hexToTextTailwind(colors.textSecondary),
    tertiary: hexToTextTailwind(colors.textTertiary),
    muted: hexToTextTailwind(colors.textMuted),
    inverse: 'text-[#1A1412]',
  },
  // Borders
  border: {
    default: hexToBorderTailwind(colors.border),
    hover: hexToBorderTailwind(colors.borderHover),
    focus: hexToBorderTailwind(brand.primary),
    active: `${hexToBorderTailwind(brand.primary)}/30`,
    activeHover: `hover:${hexToBorderTailwind(brand.primary)}/30`,
    badge: hexToBorderTailwind(colors.border),
    subtle: hexToBorderTailwind(colors.borderSubtle),
  },
  // Effects
  effects: {
    glow: `${hexToTailwind(brand.primary)}/5`,
    iconBg: `${hexToTailwind(brand.primary)}/10`,
    shadowCard: 'shadow-black/50',
  },
  // Primary color (accent)
  primary: {
    text: hexToTextTailwind(brand.primary),
    bg: hexToTailwind(brand.primary),
    bgHover: `hover:${hexToTailwind(brand.primaryHover)}`,
    bgLight: `${hexToTailwind(brand.primary)}/10`,
    bgLighter: `${hexToTailwind(brand.primary)}/5`,
    border: hexToBorderTailwind(brand.primary),
    borderHover: `hover:${hexToBorderTailwind(brand.primary)}`,
    borderLight: `${hexToBorderTailwind(brand.primary)}/30`,
    borderLighter: `${hexToBorderTailwind(brand.primary)}/20`,
    hover: `hover:${hexToTextTailwind(brand.primary)}`,
    shadow: 'shadow-[0_4px_6px_-4px_rgba(180,140,75,0.2),_0_10px_15px_-3px_rgba(180,140,75,0.2)]',
    ring: `focus:ring-[${brand.primary}]/10`,
    ringFocus: `focus:ring-[3px] focus:ring-[${brand.primary}]/10`,
  },
  // Buttons
  button: {
    secondary: `${hexToTailwind(colors.surface)} ${hexToTextTailwind(colors.textPrimary)} hover:${hexToTailwind(colors.border)} ${hexToBorderTailwind(colors.border)}`,
    ghost: `bg-transparent ${hexToTextTailwind(colors.textSecondary)} hover:${hexToTextTailwind(colors.textPrimary)}`,
  },
  // Shadows
  shadow: 'shadow-lg shadow-black/20',
};
