import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getAttribution } from '../lib/attribution';

/** Invoke only where the destination's actual content has successfully loaded. */
export function useAttributionReady(ready = true) {
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (ready) getAttribution().pageReady();
  }, [ready, pathname, search]);
}
