/**
 * Размеры компонентов сайта. Общие правила трёх платформ — в tokens.ts и docs/SHARED-DESIGN-SYSTEM.md.
 * Размеры в CSS px, цвета — названия ролей из tokens.ts. auto означает высоту по содержимому и padding.
 */

import { fontFamily, radius, size, spacing, text } from './tokens';

export const button = {
  height: size.control,
  paddingHorizontal: spacing[6],
  borderRadius: radius.pill,
  textTransform: 'lowercase',
  fontSize: text.headline.size,
  lineHeight: text.headline.lineHeight,
  fontWeight: text.headline.weight,
  fontFamily: fontFamily,
  gap: spacing[2],
  variants: {
    primary: {
      background: 'accent',
      text: 'onAccent',
      backgroundHover: 'accentPressed',
    },
    secondary: {
      background: 'surface',
      text: 'text',
      border: 'border',
      backgroundHover: 'border',
    },
    ghost: {
      background: 'transparent',
      text: 'textSecondary',
      textHover: 'text',
    },
  },
  states: {
    disabledOpacity: 0.5,
    pressScale: 0.98,
    focusRingWidth: 2,
    focusRingColor: 'accent',
    focusRingOpacity: 0.5,
    focusRingOffset: 2,
  },
} as const;

export const input = {
  height: size.control,
  paddingHorizontal: spacing[5],
  paddingHorizontalWithIcon: 48,
  borderRadius: radius.pill,
  fontSize: text.body.size,
  lineHeight: text.body.lineHeight,
  labelFontSize: text.callout.size,
  labelFontWeight: 600,
  borderWidth: 1,
  states: {
    defaultBorder: 'border',
    focusBorder: 'accent',
    focusRingWidth: 4,
    focusRingColor: 'accent',
    focusRingOpacity: 0.12,
    placeholder: 'textSecondary',
  },
} as const;

export const card = {
  borderRadius: radius.card,
  borderWidth: 1,
  padding: spacing[4],
  photoAspectRatio: '16:9',
  hoverTranslateY: -2,
  hoverTransitionMs: 150,
  photoHoverScale: 1.035,
  photoTransitionMs: 500,
  states: {
    defaultBorder: 'border',
    hoverBorder: 'accent',
    hoverBorderOpacity: 112 / 255,
    shadow: 'web.shadowCard',
    shadowHover: 'web.shadowCardHover',
  },
} as const;

export const checkInCard = {
  borderRadius: radius.card,
  borderWidth: 1,
  padding: 16,
  paddingDesktop: 20,
  avatarSize: 48,
  authorFontSize: text.callout.size,
  dateFontSize: text.caption.size,
  shopFontSize: text.title3.size,
  starSize: 20,
  bodyFontSize: text.body.size,
  bodyLineHeight: text.body.lineHeight,
  drink: { placement: 'bottom-right', layout: 'horizontal', verticalAlign: 'center', photoSize: 80, photoFit: 'contain', fallbackIconSize: 32, fontSize: text.callout.size },
  photos: { borderRadius: radius.photo, gap: 4, singleAspectRatio: '3:2', feedSingleAspectRatio: '2:1', twoAspectRatio: '8:3', collageAspectRatio: '4:3', fourAspectRatio: '4:3' },
  reaction: { iconSize: 26, minHeight: 44, color: 'accent', fontSize: text.callout.size },
} as const;

export const publicProfile = {
  maxWidth: 680,
  maxWidthDesktop: 1280,
  twoColumnBreakpoint: 1024,
  overviewWidthDesktop: 420,
  overviewStickyGap: 16,
  overviewFocusInset: 6,
  columnGapDesktop: 32,
  columnGapWide: 48,
  paddingHorizontal: 16,
  paddingHorizontalDesktop: 32,
  headerTouchTarget: 44,
  avatarSize: 88,
  avatarSizeNarrow: 72,
  avatarSizeDesktop: 104,
  nameFontSize: text.title2.size,
  nameFontSizeDesktop: text.title1.size,
  statFontSize: text.title3.size,
  statLabelFontSize: text.caption.size,
  sectionGap: 20,
  weekBorderRadius: radius.card,
  calendarDayBorderRadius: radius.photo,
  favoriteWidth: 160,
  favoriteWidthDesktop: 192,
  checkInPageSize: 10,
  checkInPrefetchMargin: 400,
  dialogMaxWidth: 640,
  dialogMaxHeight: '85dvh',
  dialogBorderRadius: radius.card,
  activityTimeZone: 'Europe/Minsk',
} as const;

export const toast = {
  minWidth: 320,
  maxWidth: 448,
  padding: spacing[4],
  borderRadius: radius.photo,
  fontSize: text.callout.size,
  fontWeight: 500,
  gap: spacing[3],
  durationMs: 5000,
  iconSize: 20,
  imageSize: 80,
} as const;

export const header = {
  height: 64,
  maxWidth: 1280,
  paddingHorizontal: { mobile: 16, desktop: 32 },
  backdropBlur: 24,
  desktopBreakpoint: 1024,
  wordmarkSize: text.title3.size,
  wordmarkWeight: 800,
  menuButtonSize: 48,
  menuItemMinHeight: 52,
  menuFontSize: text.title3.size,
  navItemMinHeight: 48,
  navFontSize: text.headline.size,
  navFontWeight: 600,
  downloadMinHeight: size.control,
  downloadBorderRadius: radius.pill,
} as const;

export const businessPage = {
  maxWidth: 1280,
  paddingHorizontal: { mobile: 20, desktop: 32 },
  desktopBreakpoint: 1024,
  sectionPaddingVertical: { mobile: 64, desktop: 88 },
  heroTitleSize: { min: 34, max: 68 },
  headingSize: { min: 30, max: 52 },
  bodySize: text.body.size,
  introSize: text.body.size,
  labelSize: text.callout.size,
  buttonMinHeight: size.control,
  buttonRadius: radius.pill,
  panelRadius: radius.card,
  focusOutlineWidth: 2,
  focusOutlineOffset: 4,
} as const;

export const badge = {
  paddingVertical: 4,
  paddingHorizontal: 12,
  borderRadius: radius.pill,
  fontSize: text.small.size,
  fontWeight: text.small.weight,
} as const;

export const loader = {
  defaultSize: 48,
  buttonSize: 20,
  color: 'accent',
  borderWidthRatio: 16,
  minBorderWidth: 2,
  borderWidthRounding: 'round',
} as const;

export const shopDetail = {
  maxWidth: { mobile: 1120, desktop: 1280 },
  contentMaxWidth: 920,
  mobilePadding: 16,
  desktopPadding: 32,
  desktopLayout: { breakpoint: 1024, sidebarWidth: 320, wideBreakpoint: 1280, wideSidebarWidth: 352, gap: 28, wideGap: 32 },
  sectionGap: { mobile: 24, desktop: 28 },
  heroHeight: { mobile: 340, tablet: 420, desktop: 380, wideDesktop: 420 },
  heroRadius: radius.card,
  heroTitleSize: text.title1.size,
  waveBadge: { fontSize: text.small.size, radius: radius.pill, paddingVertical: 3, paddingHorizontal: 10 },
  cardRadius: radius.card,
  statRadius: radius.block,
  minimumTouchTarget: 44,
  featurePreviewCount: 5,
  menuPhoto: { width: 124, height: 248 },
  publicCheckInsPageSize: 10,
  priceDialog: { maxWidth: 440, maxHeight: '85dvh', mobilePlacement: 'bottom' },
  colors: {
    background: 'background', surface: 'surface', border: 'border',
    text: 'text', muted: 'textSecondary', accent: 'accent',
  },
} as const;

export const roasterDiscoveryCard = {
  borderRadius: radius.card,
  padding: spacing[3],
  gap: spacing[3],
  borderWidth: 1,
  shadow: 'none',
  logo: { width: 64, height: 64, borderRadius: radius.photo, fit: 'contain' },
  title: { fontSize: text.title3.size, lineHeight: text.title3.lineHeight, fontWeight: text.title3.weight, maxLines: 1 },
  description: { fontSize: text.callout.size, lineHeight: text.callout.lineHeight, maxLines: 3 },
  counters: { iconSize: 20, fontSize: text.callout.size, labelSize: text.caption.size, separatorHeight: 20, emptyValue: '—' },
  grid: { columns: { mobile: 1, tablet: 2, desktop: 3 }, gap: { mobile: 12, tablet: 16 }, tabletBreakpoint: 640, desktopBreakpoint: 1024 },
  colors: { background: 'surface', border: 'border', text: 'text', muted: 'textSecondary' },
} as const;

export const shopQuickFilters = {
  labels: ['Рядом', 'Открыто', 'Новые', 'Уже был', 'Избранное', 'Specialty', 'Кофейня', 'Кафе'],
  gap: spacing[2],
  minimumTouchTarget: 44,
  iconSize: 18,
  layout: 'horizontal-scroll',
  nearbyRadiusKm: 3,
  personalAction: 'app-download-dialog',
} as const;

export const components = {
  button,
  input,
  card,
  checkInCard,
  publicProfile,
  shopDetail,
  roasterDiscoveryCard,
  shopQuickFilters,
  toast,
  header,
  businessPage,
  badge,
  loader,
} as const;
