import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiRequestError } from '../../api/core/types';
import { readOwnerMenu, saveOwnerMenu } from '../../api/ownerCatalogMenu';
import type { ShopMenuItemDto } from '../../api/menu';
import { getErrorMessage } from '../../utils/errors';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input } from '../ui/Input';
import { LoadError } from '../ui/LoadError';
import { NativeSelect } from '../ui/NativeSelect';

type Edit = { present: boolean; price: string };
const priceValue = (price: string) => /^\d{1,7}([.,]\d{1,2})?$/.test(price.trim()) && Number(price.replace(',', '.')) > 0
  ? Number(price.replace(',', '.')) : null;

export function OwnerMenuPanel({ userId, shopId, publicSlug, active, onDirtyChange }: {
  userId: string; shopId: string; publicSlug?: string; active: boolean; onDirtyChange: (dirty: boolean) => void;
}) {
  const qc = useQueryClient();
  const key = ['owner', userId, 'menu', shopId] as const;
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => readOwnerMenu(shopId, signal),
    enabled: active, staleTime: Infinity, retry: false });
  const [draft, setDraft] = useState<{ revision: number; edits: Record<string, Edit> }>();
  const [candidate, setCandidate] = useState('');
  const items = (query.data?.menu?.items ?? []).filter(item => item.slug !== 'other');
  const current = (item: ShopMenuItemDto) => draft?.edits[item.slug] ?? { present: item.availability === 'Present', price: item.price == null ? '' : String(item.price) };
  const rows = items.filter(item => current(item).present);
  const candidates = items.filter(item => !current(item).present);
  const edits = Object.entries(draft?.edits ?? {});
  const dirty = edits.length > 0;
  useEffect(() => { onDirtyChange(dirty); return () => onDirtyChange(false); }, [dirty, onDirtyChange]);
  const invalid = edits.some(([, edit]) => edit.present && priceValue(edit.price) === null);

  function change(item: ShopMenuItemDto, next: Edit) {
    if (!query.data) return;
    const revision = query.data.revision;
    setDraft(old => {
      const updated = { ...old?.edits };
      const wasPresent = item.availability === 'Present';
      if ((!wasPresent && !next.present) || (wasPresent && next.present && priceValue(next.price) === item.price)) delete updated[item.slug];
      else updated[item.slug] = next;
      return Object.keys(updated).length ? { revision: old?.revision ?? revision, edits: updated } : undefined;
    });
  }

  const save = useMutation({
    mutationFn: () => saveOwnerMenu(shopId, draft!.revision, edits.map(([slug, edit]) => ({
      slug, availability: edit.present ? 'Present' : 'Absent',
      price: edit.present ? priceValue(edit.price) : null,
      volumeMl: items.find(item => item.slug === slug)?.volumeMl ?? null,
    }))),
    onSuccess: data => {
      qc.setQueryData(key, data);
      setDraft(undefined);
      if (publicSlug) void qc.invalidateQueries({ queryKey: ['loyalty-menu', publicSlug] });
    },
  });
  const conflict = save.error instanceof ApiRequestError && save.error.status === 409;

  if (query.isPending) return <p role="status" className="text-sm text-text-muted">Загружаем меню…</p>;
  if (query.isError && !query.data) return <LoadError message="Не удалось загрузить меню" onRetry={() => void query.refetch()} />;
  return <Card className="space-y-4 p-4 sm:p-5">
    {rows.length ? <ul className="divide-y divide-border-light dark:divide-border-dark">
      {rows.map(item => <li key={item.slug} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <span className="min-w-0 flex-1 text-sm font-medium">{item.nameRu || item.nameEn || item.slug}</span>
        <Input aria-label={`Цена: ${item.nameRu || item.slug}`} placeholder="Цена, BYN" inputMode="decimal" maxLength={10}
          className="w-24" value={current(item).price} disabled={save.isPending} onChange={event => change(item, { present: true, price: event.target.value })} />
        <Button type="button" variant="ghost" aria-label={`Убрать: ${item.nameRu || item.slug}`}
          disabled={save.isPending} onClick={() => change(item, { present: false, price: '' })}>Убрать</Button>
      </li>)}
    </ul> : <p className="text-sm text-text-muted">Пока нет напитков в меню.</p>}
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect className="w-auto min-w-0 flex-1" aria-label="Напиток из каталога" value={candidate}
        onChange={event => setCandidate(event.target.value)} disabled={save.isPending || !candidates.length}>
        <option value="">Выберите напиток</option>
        {candidates.map(item => <option key={item.slug} value={item.slug}>{item.nameRu || item.nameEn || item.slug}</option>)}
      </NativeSelect>
      <Button type="button" variant="secondary" disabled={!candidate || save.isPending} onClick={() => {
        const item = candidates.find(row => row.slug === candidate);
        if (item) change(item, { present: true, price: '' });
        setCandidate('');
      }}>Добавить</Button>
    </div>
    {invalid && <p className="text-sm text-text-muted">Укажите цену больше нуля для добавленных напитков.</p>}
    {save.isError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">
      {conflict ? 'Меню изменилось. Обновите страницу, чтобы увидеть актуальные данные.' : getErrorMessage(save.error, 'Не удалось сохранить меню')}
    </p>}
    <Button type="button" loading={save.isPending} disabled={!dirty || invalid || conflict} onClick={() => save.mutate()}>Сохранить меню</Button>
  </Card>;
}
