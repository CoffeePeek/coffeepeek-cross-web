import { useCallback, useEffect } from 'react';

const MESSAGE = 'Есть несохранённые изменения. Уйти без сохранения?';

/**
 * Asks before unsaved edits are lost: on reload/close and on clicks on in-app links.
 * Returns `confirmLeave` for buttons that call navigate() themselves.
 * shortcut: browser Back is not covered — BrowserRouter has no blocker; move to a data router for useBlocker.
 */
export function useUnsavedChangesGuard(dirty: boolean): () => boolean {
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = (event.target as Element | null)?.closest?.('a[href]');
      if (!link || link.getAttribute('target') === '_blank') return;
      if (!window.confirm(MESSAGE)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);

  return useCallback(() => !dirty || window.confirm(MESSAGE), [dirty]);
}
