import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { SERVER_CONTENT_ID } from '../lib/ssrHydration';

/** Keep the coffee catalog in place while its filters update. */
export function ScrollToTop({ prerendered = false }: { prerendered?: boolean }) {
  const { pathname, search } = useLocation();
  const previousPath = useRef<string | null>(null);

  useEffect(() => {
    // The visitor may already be reading the server's HTML when React starts.
    const takingOver = previousPath.current === null && (prerendered || !!document.getElementById(SERVER_CONTENT_ID));
    if (!takingOver && (pathname !== '/coffees' || previousPath.current !== pathname)) window.scrollTo(0, 0);
    previousPath.current = pathname;
  }, [pathname, search, prerendered]);

  return null;
}
