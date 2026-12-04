import { useSyncExternalStore } from 'react';

const query = '(min-width: 1024px)';
const subscribe = (notify: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
};
const getSnapshot = () => window.matchMedia(query).matches;
const getServerSnapshot = () => false;

/** Layout follows the CSS breakpoint while keeping one copy of each public action. */
export function useDesktopShopLayout() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
