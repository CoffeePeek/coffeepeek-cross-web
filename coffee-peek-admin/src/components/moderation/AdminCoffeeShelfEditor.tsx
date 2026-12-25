import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { branchShelfQueryKey, getAdminCoffeeShelf, replaceAdminCoffeeShelf, searchShelfCandidates, shelfItemKey, type AdminShelfItem } from '../../api/adminCoffeeShelf';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Input } from '../ui/Input';

const LIMIT = 100;

export function AdminCoffeeShelfEditor({ shopId, active, ownerId, profileRevision, onDirtyChange }: {
  shopId: string; active: boolean; ownerId?: string; profileRevision?: number; onDirtyChange?: (dirty: boolean) => void;
}) {
  const qc = useQueryClient();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const [draft, setDraft] = useState<AdminShelfItem[] | null>(null);
  const [term, setTerm] = useState('');
  const [query, setQuery] = useState({ term: '', page: 1 });
  const [saving, setSaving] = useState(false);
  const [reloadRequired, setReloadRequired] = useState(false);
  const [confirmReload, setConfirmReload] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const isOwner = ownerId !== undefined;
  const scope = isOwner ? 'owner' : 'admin';
  const key = ownerId !== undefined ? ['owner', ownerId, 'branch-coffee-shelf', shopId] as const : branchShelfQueryKey(shopId);
  const current = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getAdminCoffeeShelf(shopId, signal, scope),
    enabled: active,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const candidates = useQuery({
    queryKey: ['admin', 'branch-coffee-candidates', query.term, query.page],
    queryFn: ({ signal }) => searchShelfCandidates(query.term, query.page, signal),
    enabled: active && !!query.term,
    retry: false,
  });
  const items = draft ?? current.data?.items ?? [];
  const selected = new Set(items.map(shelfItemKey));
  const baseline = new Map(current.data?.items.map(item => [shelfItemKey(item), item.isAvailable]));
  const changed = Boolean(current.data) && (items.length !== baseline.size || items.some(item => baseline.get(shelfItemKey(item)) !== item.isAvailable));
  const editingLocked = saving || current.isFetching || !current.data || reloadRequired || current.isError;
  const refreshShelf = current.refetch;
  const shelfRevision = current.data?.revision;
  useEffect(() => {
    // Owner profile writes share the revision. Refresh only clean drafts.
    if (active && !changed && !saving && profileRevision !== undefined &&
      shelfRevision !== undefined && profileRevision > shelfRevision) void refreshShelf();
  }, [active, changed, saving, profileRevision, shelfRevision, refreshShelf]);
  const canSave = changed && !editingLocked;
  // Owner shelf loads by itself. Offer a manual fetch only to recover from a failed fetch or stale write.
  const showReload = !isOwner || current.isError || reloadRequired;
  const showSave = !isOwner || (changed && !reloadRequired && !current.isError);
  useEffect(() => {
    onDirtyChange?.(changed);
    return () => onDirtyChange?.(false);
  }, [changed, onDirtyChange]);

  async function reload() {
    setConfirmReload(false);
    setError('');
    setMessage('');
    const fresh = await current.refetch();
    if (fresh.isSuccess) {
      setDraft(null);
      setReloadRequired(false);
      setMessage('Загружена актуальная полка.');
    } else {
      setError('Не удалось загрузить актуальную полку.');
    }
  }

  async function save() {
    if (!current.data || !canSave || controller.current) return;
    const run = new AbortController();
    controller.current = run;
    setSaving(true);
    setConfirmClear(false);
    setError('');
    setMessage('');
    try {
      const updated = await replaceAdminCoffeeShelf(shopId, current.data.revision, items, run.signal, scope);
      if (run.signal.aborted) return;
      qc.setQueryData(key, updated);
      if (ownerId !== undefined) void qc.invalidateQueries({ queryKey: ['owner', ownerId, 'shop', shopId] });
      else void qc.invalidateQueries({ queryKey: ['admin', 'published-shop', shopId] });
      setDraft(null);
      setMessage('Полка сохранена.');
    } catch (failure) {
      if (run.signal.aborted) return;
      const status = (failure as { status?: number } | null)?.status;
      if (status === 409 || status === 428) {
        setReloadRequired(true);
        setError('Полка или карточка кофейни уже изменилась. Загрузите новую версию и проверьте остатки перед сохранением.');
      } else if (status === 400) {
        setError('Проверьте, что все фасовки доступны для выбора. Сервер не принял изменения.');
      } else {
        setReloadRequired(true);
        setError('Не удалось подтвердить сохранение. Загрузите актуальную полку, прежде чем сохранять снова.');
      }
    } finally {
      if (!run.signal.aborted) {
        controller.current = null;
        setSaving(false);
      }
    }
  }

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div>
        <h2 className="text-lg font-semibold">{isOwner ? 'Кофе в продаже' : 'Полка зерна'}</h2>
        <p className="text-sm text-text-muted">{isOwner ? 'Пачки, которые гости могут купить в этой кофейне.' : 'Остатки конкретной кофейни. Меню, цены и онлайн-предложения обжарщика не изменятся.'}</p>
      </div>
      {current.isPending && <p role="status">Загружаем полку…</p>}
      {current.isError && !error && <p className="text-sm text-red-700 dark:text-red-300" role="alert">Не удалось загрузить полку.</p>}
      {error && <p className="text-sm text-red-700 dark:text-red-300" role="alert">{error}</p>}
      {message && <p className="text-sm text-text-muted" role="status">{message}</p>}
      {current.data && (
        <>
          {items.length > 0 && <ul className="divide-y divide-border-light dark:divide-border-dark" role="list">
            {items.map(item => (
              <li key={shelfItemKey(item)} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <span className="min-w-0 break-words"><strong>{item.coffeeName}</strong> · {item.weightGrams} г</span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-11 items-center gap-2">
                    <input type="checkbox" checked={item.isAvailable} disabled={editingLocked}
                      aria-label={`В наличии: ${item.coffeeName}, ${item.weightGrams} г`}
                      onChange={event => {
                        const isAvailable = event.target.checked;
                        setDraft(items.map(row => shelfItemKey(row) === shelfItemKey(item) ? { ...row, isAvailable } : row));
                      }} />
                    В наличии
                  </label>
                  <Button variant="ghost" disabled={editingLocked} className="min-h-11"
                    aria-label={`Убрать: ${item.coffeeName}, ${item.weightGrams} г`}
                    onClick={() => setDraft(items.filter(row => shelfItemKey(row) !== shelfItemKey(item)))}>Убрать</Button>
                </div>
              </li>
            ))}
          </ul>}
          {!isOwner && !items.length && <p className="text-sm text-text-muted">На полке пока нет фасовок.</p>}
          <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
            event.preventDefault();
            if (term.trim() && !editingLocked) setQuery({ term: term.trim(), page: 1 });
          }}>
            <label className="min-w-0 flex-1 text-sm font-medium">
              {isOwner ? 'Добавить пачку из каталога' : 'Найти пачку в каталоге'}
              <Input value={term} onChange={event => setTerm(event.target.value)} maxLength={120} disabled={editingLocked}
                placeholder="Название кофе" className="mt-1 min-h-11" />
            </label>
            <Button type="submit" variant="secondary" disabled={!term.trim() || editingLocked} className="min-h-11">Найти</Button>
          </form>
          {!!query.term && <div className="space-y-2" aria-label="Найденные фасовки">
            {candidates.isFetching && <p role="status" className="text-sm">Поиск…</p>}
            {candidates.isError && <p role="alert" className="text-sm">Не удалось найти кофе. <button className="underline" type="button" onClick={() => void candidates.refetch()}>Повторить поиск</button></p>}
            {candidates.isSuccess && !candidates.data.items.length && <p className="text-sm text-text-muted">На этой странице нет найденных фасовок с указанным весом.</p>}
            {!!candidates.data?.items.length && <ul className="space-y-1" role="list">
              {candidates.data.items.map(item => (
                <li key={shelfItemKey(item)} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>{item.coffeeName} · {item.weightGrams} г</span>
                  <Button variant="secondary" size="sm" className="min-h-11"
                    disabled={editingLocked || items.length >= LIMIT || selected.has(shelfItemKey(item))}
                    onClick={() => { setMessage(''); setDraft([...items, item]); }}>{selected.has(shelfItemKey(item)) ? 'На полке' : 'Добавить'}</Button>
                </li>
              ))}
            </ul>}
            {(query.page > 1 || (candidates.data?.totalPages ?? 0) > query.page) &&
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" disabled={candidates.isFetching || query.page <= 1} onClick={() => setQuery({ ...query, page: query.page - 1 })}>Назад</Button>
                <span className="text-sm">Страница {query.page}</span>
                <Button variant="secondary" disabled={candidates.isFetching || (candidates.data?.totalPages ?? 0) <= query.page}
                  onClick={() => setQuery({ ...query, page: query.page + 1 })}>Дальше</Button>
              </div>}
          </div>}
        </>
      )}
      {(showSave || showReload) && <div className="flex flex-wrap gap-2">
        {showSave && <Button type="button" loading={saving} disabled={!canSave} className="min-h-11"
          onClick={() => items.length ? void save() : setConfirmClear(true)}>Сохранить полку</Button>}
        {showReload && <Button type="button" variant="secondary" disabled={saving || current.isFetching} className="min-h-11"
          onClick={() => changed ? setConfirmReload(true) : void reload()}>{isOwner && !reloadRequired ? 'Повторить загрузку' : 'Загрузить актуальную полку'}</Button>}
      </div>}
      <ConfirmDialog isOpen={confirmClear} title="Очистить полку?"
        message="Все пачки будут убраны из этой кофейни. Остальные филиалы не изменятся."
        confirmLabel="Очистить полку" variant="danger" onConfirm={save} onCancel={() => setConfirmClear(false)} />
      <ConfirmDialog isOpen={confirmReload} title="Загрузить актуальную полку?"
        message="Несохранённые локальные изменения будут отброшены только после успешной загрузки."
        confirmLabel="Загрузить" onConfirm={reload} onCancel={() => setConfirmReload(false)} />
    </Card>
  );
}
