import type { SVGProps } from 'react';

const paths = {
  minsk: 'M2 21H22 M4 21V5H10V21 M14 21V5H20V21 M5 5V3H9V5 M15 5V3H19V5 M6 9H8 M16 9H18 M6 13H8 M16 13H18 M7 21V17 M17 21V17',
  grodno: 'M3 21V8L6 5L9 8V21 M15 21V8L18 5L21 8V21 M6 3V5 M18 3V5 M9 13L12 10L15 13 M3 21H21 M6 11V12 M18 11V12 M6 16V17 M18 16V17 M12 21V16',
  brest: 'M4 20V4H7.5V8H9.5V6.5H14.5V8H16.5V4H20V20H14.5V17.5C14.5 16.1 13.4 15 12 15C10.6 15 9.5 16.1 9.5 17.5V20H4Z M10.5 6.5V10H13.5V6.5 M8 12V13 M16 12V13',
  mogilev: 'M3 21H21 M7 21V6H17V21 M7 6L12 3L17 6 M12 3V1.75 M10 21V17H14V21 M12 9V12H14 M4 21V15H7 M17 15H20V21',
  gomel: 'M2 21H22 M3 21V12H15V21 M3 12L9 8L15 12 M6 13V20 M9 13V20 M12 13V20 M16 21V7H21V21 M16 7L18.5 4L21 7 M18.5 10V11 M18.5 15V16',
  vitebsk: 'M2 14C7 7 15 5 22 9 M2 14C8 11 15 10 22 9 M4 14V19 M20 10V19 M2 19H22 M8 16H17',
  lida: 'M3 21V6H5V9H7V6H9V21 M15 21V6H17V9H19V6H21V21 M3 21H21 M9 12H15 M10 21V18C10 16.9 10.9 16 12 16C13.1 16 14 16.9 14 18V21',
  slutsk: 'M3 8H21V16H3Z M6 8V16 M18 8V16 M9 12L12 9.5L15 12L12 14.5Z M3 10H1.5 M3 14H1.5 M21 10H22.5 M21 14H22.5',
  moscow: 'M2 21H22 M9 21V12H15V21 M9 12C9 9 12 7 12 4C12 7 15 9 15 12Z M3 21V15H7V21 M3 15C3 13 5 12 5 10C5 12 7 13 7 15Z M17 21V15H21V21 M17 15C17 13 19 12 19 10C19 12 21 13 21 15Z M12 17V21',
  all: 'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12Z M15.5 8.5L13.7 13.7L8.5 15.5L10.3 10.3Z M12 3V5 M12 19V21 M3 12H5 M19 12H21',
  fallback: 'M12 21C10 18.5 5 14.8 5 10A7 7 0 1 1 19 10C19 14.8 14 18.5 12 21Z M14 10A2 2 0 1 1 10 10A2 2 0 1 1 14 10Z',
} as const;

export function CityLandmarkIcon({ city, ...props }: SVGProps<SVGSVGElement> & { city: string }) {
  const slug = city.trim().toLowerCase();
  const key = slug === 'mogilyov' ? 'mogilev' : slug === 'moskva' ? 'moscow' : slug || 'all';
  const path = Object.hasOwn(paths, key) ? paths[key as keyof typeof paths] : paths.fallback;
  return (
    <svg {...props} aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  );
}
