export const SERVER_CONTENT_ID = 'server-rendered-content';

/** API response that api/public-page.mjs already fetched for this document's entity. */
export function readPageData(kind: 'shops' | 'users' | 'check-ins', id: string | undefined): unknown {
  if (typeof document === 'undefined') return undefined;
  try {
    const page = JSON.parse(document.getElementById('page-data')?.textContent || 'null');
    return page?.kind === kind && page.id === id ? page.body : undefined;
  } catch {
    return undefined;
  }
}
