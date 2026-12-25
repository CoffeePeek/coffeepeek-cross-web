import { useEffect, useRef, useState } from 'react';
import { collectOpenOperationalLogIds, type OperationalLogSearch } from '../api/operationalLogs';
import { getErrorMessage } from '../utils/errors';

const EMPTY_IDS = new Set<string>();

export function useOperationalLogSelection(search: OperationalLogSearch, view: string) {
  const { page: _page, pageSize: _pageSize, ...filters } = search;
  const key = JSON.stringify([view, filters]);
  const [selection, setSelection] = useState({ key, ids: new Set<string>() });
  const [collection, setCollection] = useState({ key, pending: false, error: '' });
  const controller = useRef<AbortController | null>(null);
  const currentKey = useRef(key);
  currentKey.current = key;
  useEffect(() => {
    setSelection({ key, ids: new Set() });
    setCollection({ key, pending: false, error: '' });
    return () => controller.current?.abort();
  }, [key]);
  const ids = selection.key === key ? selection.ids : EMPTY_IDS;
  const collecting = collection.key === key && collection.pending;

  function toggle(targets: string[], checked: boolean) {
    setSelection(previous => {
      const next = new Set(previous.key === key ? previous.ids : []);
      for (const id of targets) if (checked) next.add(id); else next.delete(id);
      return { key, ids: next };
    });
  }
  function clear() {
    controller.current?.abort();
    setSelection({ key, ids: new Set() });
    setCollection({ key, pending: false, error: '' });
  }
  async function selectAllMatching() {
    controller.current?.abort();
    const operation = new AbortController();
    controller.current = operation;
    setCollection({ key, pending: true, error: '' });
    try {
      const matching = await collectOpenOperationalLogIds(filters, operation.signal);
      if (!operation.signal.aborted && currentKey.current === key) {
        setSelection({ key, ids: new Set(matching) });
        setCollection({ key, pending: false, error: matching.length ? '' : 'Открытых ошибок по этим фильтрам нет.' });
      }
    } catch (failure) {
      if (!operation.signal.aborted && currentKey.current === key) {
        const status = (failure as { status?: number }).status;
        setCollection({ key, pending: false, error: status === 422
          ? 'Найдено больше 10 000 ошибок. Сузьте период или выберите сервис.'
          : getErrorMessage(failure, 'Не удалось выбрать все ошибки. Попробуйте ещё раз.') });
      }
    }
  }
  return { ids, toggle, clear, selectAllMatching, collecting, error: collection.key === key ? collection.error : '' };
}
