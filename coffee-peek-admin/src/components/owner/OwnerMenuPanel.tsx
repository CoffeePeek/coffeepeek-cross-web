import { useEffect, useState } from 'react';
import { GripVertical, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiRequestError } from '../../api/core/types';
import { ownerMenuKey, readOwnerMenu, saveOwnerMenu } from '../../api/ownerCatalogMenu';
import type { ShopMenuItemDto } from '../../api/menu';
import { getErrorMessage } from '../../utils/errors';
import { usePointerReorder } from '../../hooks/usePointerReorder';
import { OwnerDrinkIcon } from './OwnerDrinkIcon';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input } from '../ui/Input';
import { LoadError } from '../ui/LoadError';
import { NativeSelect } from '../ui/NativeSelect';

type Edit = { present: boolean; price: string };
type Draft = { revision: number; edits: Record<string, Edit>; order?: string[] };
const sameOrder = (left: string[], right: string[]) =>
  left.length === right.length && left.every((slug, index) => slug === right[index]);
const nameOf = (item: ShopMenuItemDto) => item.nameRu || item.nameEn || item.slug;

const priceValue = (price: string) => /^\d{1,7}([.,]\d{1,2})?$/.test(price.trim()) && Number(price.replace(',', '.')) > 0
  ? Number(price.replace(',', '.')) : null;

export function OwnerMenuPanel({ userId, shopId, active, onDirtyChange }: {
  userId: string; shopId: string; active: boolean; onDirtyChange: (dirty: boolean) => void;
}) {
  const qc = useQueryClient();
  const key = ownerMenuKey(userId, shopId);
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => readOwnerMenu(shopId, signal),
    enabled: active, staleTime: Infinity, retry: false });
  const [draft, setDraft] = useState<Draft>();
  const [candidate, setCandidate] = useState('');
  const items = (query.data?.menu?.items ?? []).filter(item => item.slug !== 'other');
  const current = (item: ShopMenuItemDto) => draft?.edits[item.slug] ?? { present: item.availability === 'Present', price: item.price == null ? '' : String(item.price) };
  const [announcement, setAnnouncement] = useState('');
  const baseline = items.filter(item => item.availability === 'Present').map(item => item.slug);
  const itemsBySlug = new Map(items.map(item => [item.slug, item]));
  const present = items.filter(item => current(item).present).map(item => item.slug);
  const order = [...(draft?.order ?? baseline).filter(slug => present.includes(slug))];
  for (const slug of present) if (!order.includes(slug)) order.push(slug);
  const rows = order.map(slug => itemsBySlug.get(slug)!);
  const orderChanged = !sameOrder(order, baseline);
  const candidates = items.filter(item => !current(item).present);
  const edits = Object.entries(draft?.edits ?? {});
  const dirty = edits.length > 0 || orderChanged;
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
      const keptOrder = old?.order?.filter(slug => slug !== item.slug || next.present);
      return Object.keys(updated).length || (keptOrder && !sameOrder(keptOrder, baseline))
        ? { revision: old?.revision ?? revision, edits: updated, order: keptOrder } : undefined;
    });
  }

  const save = useMutation({
    mutationFn: () => saveOwnerMenu(shopId, draft!.revision, edits.map(([slug, edit]) => ({
      slug, availability: edit.present ? 'Present' : 'Absent',
      price: edit.present ? priceValue(edit.price) : null,
      volumeMl: items.find(item => item.slug === slug)?.volumeMl ?? null,
    })), orderChanged ? order : undefined),
    onSuccess: data => {
      qc.setQueryData(key, data);
      setDraft(undefined);
    },
  });
  const conflict = save.error instanceof ApiRequestError && save.error.status === 409;
  function reorder(from: number, to: number) {
    if (!query.data || save.isPending || conflict || to < 0 || to >= order.length || from === to || !rows[from]) return;
    const updated = [...order];
    const [slug] = updated.splice(from, 1);
    updated.splice(to, 0, slug);
    const revision = query.data.revision;
    setDraft(old => sameOrder(updated, baseline) && !Object.keys(old?.edits ?? {}).length
      ? undefined
      : { revision: old?.revision ?? revision, edits: old?.edits ?? {}, order: updated });
    setAnnouncement(`${nameOf(rows[from])}: позиция ${to + 1} из ${order.length}`);
  }
  const drag = usePointerReorder(order, reorder, save.isPending || conflict || order.length < 2);

  if (query.isPending) return <p role="status" className="text-sm text-text-muted">Загружаем меню…</p>;
  if (query.isError && !query.data) return <LoadError message="Не удалось загрузить меню" onRetry={() => void query.refetch()} />;
  return <Card className="space-y-4 p-4 sm:p-5">
    <p className="sr-only" role="status">{announcement}</p>
    {rows.length ? <ol ref={drag.listRef} aria-label="Напитки в меню" className="relative divide-y divide-border-light dark:divide-border-dark">
      {rows.map((item, index) => <li key={item.slug} data-reorder-id={item.slug}
        className={`relative flex items-center gap-1 py-2 sm:gap-3 ${drag.position?.id === item.slug ? 'opacity-50' : ''}`}>
        {drag.position?.beforeId === item.slug && <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-primary" />}
        {!drag.position?.beforeId && drag.position && index === rows.length - 1 &&
          <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-primary" />}
        <Button type="button" variant="ghost" size="icon" className="w-7 shrink-0 touch-none select-none cursor-grab active:cursor-grabbing sm:w-9"
          {...drag.handleProps(item.slug)}
          aria-label={`Переместить: ${nameOf(item)}`} aria-keyshortcuts="ArrowUp ArrowDown"
          title="Перетащите или используйте стрелки ↑ и ↓" disabled={save.isPending || conflict || rows.length < 2}
          onKeyDown={event => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            event.preventDefault();
            reorder(index, index + (event.key === 'ArrowUp' ? -1 : 1));
          }}>
          <GripVertical className="size-4" aria-hidden />
        </Button>
        <span className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
          <OwnerDrinkIcon slug={item.slug} />
          <span className="min-w-0 break-words text-sm font-medium">{nameOf(item)}</span>
        </span>
        <Input aria-label={`Цена: ${nameOf(item)}`} placeholder="Цена, BYN" inputMode="decimal" maxLength={10}
          className="w-[4.25rem] shrink-0 px-1.5 text-xs sm:w-24 sm:px-3 sm:text-sm" value={current(item).price} disabled={save.isPending}
          onChange={event => change(item, { present: true, price: event.target.value })} />
        <Button type="button" variant="ghost" size="icon" aria-label={`Убрать: ${nameOf(item)}`} title="Убрать из меню"
          className="w-8 shrink-0 text-red-700 sm:w-9 hover:bg-red-50 hover:text-red-800 dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300"
          disabled={save.isPending} onClick={() => change(item, { present: false, price: '' })}>
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </li>)}
    </ol> : <p className="text-sm text-text-muted">Пока нет напитков в меню.</p>}
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-0 flex-1 sm:flex-none">
        <NativeSelect aria-label="Напиток из каталога" value={candidate}
          onChange={event => setCandidate(event.target.value)} disabled={save.isPending || !candidates.length}>
          <option value="">Напиток</option>
          {candidates.map(item => <option key={item.slug} value={item.slug}>{nameOf(item)}</option>)}
        </NativeSelect>
      </div>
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
