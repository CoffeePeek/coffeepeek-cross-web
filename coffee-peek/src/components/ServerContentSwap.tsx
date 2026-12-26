import { useLayoutEffect } from 'react';
import { SERVER_CONTENT_ID, clearSsrData } from '../lib/ssrHydration';

/**
 * Removes the server HTML that CSS shows instead of #root. Rendered inside the routes'
 * Suspense boundary, so it runs in the commit that reveals the lazy page: one frame, no gap.
 * The server's data goes with it: by now the page has read it.
 * Keep it before the routes, so #root is already laid out when their layout effects measure it.
 */
export default function ServerContentSwap() {
  useLayoutEffect(() => {
    document.getElementById(SERVER_CONTENT_ID)?.remove();
    clearSsrData();
  }, []);
  return null;
}
