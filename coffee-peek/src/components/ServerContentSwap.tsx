import { useLayoutEffect } from 'react';
import { SERVER_CONTENT_ID } from '../lib/pageData';

/**
 * Removes the server HTML that CSS shows instead of #root. Rendered inside the routes'
 * Suspense boundary, so it runs in the commit that reveals the lazy page: one frame, no gap.
 * #page-data stays: queries with gcTime 0 can be rebuilt during a long render and read it again.
 * Keep it before the routes, so #root is already laid out when their layout effects measure it.
 */
export default function ServerContentSwap() {
  useLayoutEffect(() => {
    document.getElementById(SERVER_CONTENT_ID)?.remove();
  }, []);
  return null;
}
