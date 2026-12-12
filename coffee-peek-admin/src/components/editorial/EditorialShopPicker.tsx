import { useEffect, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { GripVertical } from "../../sf/custom";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "../../sf/icons";
import { findEditorialShops } from '../../api/editorialCollections';
import {
  editorialUnavailableLabels,
  editorialShopAvailable,
  type EditorialFormValues,
} from '../../utils/editorialCollections';
import { getErrorMessage } from '../../utils/errors';
import { usePointerReorder } from '../../hooks/usePointerReorder';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input } from '../ui/Input';
import { LoadError } from '../ui/LoadError';
import { Textarea } from '../ui/Textarea';

export function EditorialShopPicker({ disabled }: { disabled: boolean }) {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<EditorialFormValues>();
  const { fields, append, move, remove } = useFieldArray({ control, name: 'items' });
  const values = useWatch({ control });
  const items = values.items ?? [];
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const drag = usePointerReorder(fields.map(field => field.id), reorder, disabled);
  const showDropPosition = drag.position && drag.position.to !== fields.findIndex(field => field.id === drag.position?.id);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);
  const cityId = values.scope === 'City' ? values.cityId : undefined;
  const canSearch = values.scope === 'Global' || !!cityId;
  const search = useInfiniteQuery({
    queryKey: ['editorial-shop-options', debounced, cityId],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => findEditorialShops(debounced, cityId, pageParam, signal),
    getNextPageParam: (last) => last.nextCursor || undefined,
    enabled: canSearch,
    staleTime: 30_000,
  });
  const selectedIds = new Set(items.map((item) => item.shopId));
  function reorder(from: number, to: number) {
    if (disabled || to < 0 || to >= fields.length || from === to) return;
    move(from, to);
    setAnnouncement(`Кофейня перемещена на позицию ${to + 1}`);
  }
  return (
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="font-display text-lg font-semibold">
          Кофейни <span className="text-text-muted dark:text-stone-400">{items.length}/50</span>
        </h2>
        <p className="mt-1 text-sm text-text-muted dark:text-stone-400">
          Рекомендуем 4–12 мест. Порядок задаётся вручную: перетаскиванием или кнопками вверх/вниз.
        </p>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      {errors.items?.message && (
        <p role="alert" className="text-sm text-red-700">
          {errors.items.message}
        </p>
      )}
      <ol ref={drag.listRef} className="relative space-y-3" aria-label="Состав подборки в ручном порядке">
        {fields.map((field, index) => {
          const item = items[index];
          const available =
            !!item &&
            editorialShopAvailable(item as EditorialFormValues['items'][number], {
              scope: values.scope ?? 'Global',
              cityId: values.cityId ?? '',
            });
          return (
            <li
              key={field.id}
              data-reorder-id={field.id}
              className={`relative space-y-3 rounded-lg border border-border-light p-3 dark:border-border-dark ${drag.position?.id === field.id ? 'bg-primary/5 opacity-50 ring-2 ring-primary/40' : ''}`}
            >
              {showDropPosition && drag.position?.beforeId === field.id && (
                <span aria-hidden className="pointer-events-none absolute -top-2 left-0 right-0 h-1 rounded-full bg-primary" />
              )}
              <div className="flex items-start gap-2">
                <button
                  type="button"
                  {...drag.handleProps(field.id)}
                  disabled={disabled}
                  className="flex h-10 w-10 shrink-0 touch-none select-none items-center justify-center rounded cursor-grab active:cursor-grabbing text-text-muted dark:text-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed"
                  aria-label={`Перетащить ${field.name}`}
                  title="Перетащите для смены порядка. Для отмены нажмите Escape."
                >
                  <GripVertical className="h-5 w-5" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium">
                    {index + 1}. {field.name}
                  </p>
                  <p className="text-sm text-text-muted dark:text-stone-400">
                    {field.cityName || 'Город не указан'}
                    {field.address ? ` · ${field.address}` : ''}
                  </p>
                  {!available && (
                    <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">
                      Недоступна для публикации:{' '}
                      {editorialUnavailableLabels[item?.unavailableReason || ''] ||
                        item?.unavailableReason ||
                        (item?.cityId !== values.cityId && values.scope === 'City'
                          ? 'другой город'
                          : 'кофейня больше не опубликована')}
                      . Ссылка сохранена, пользователям место не показывается.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={disabled || index === 0}
                    aria-label={`Поднять ${field.name}`}
                    onClick={() => reorder(index, index - 1)}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={disabled || index === fields.length - 1}
                    aria-label={`Опустить ${field.name}`}
                    onClick={() => reorder(index, index + 1)}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={disabled}
                    aria-label={`Убрать ${field.name}`}
                    onClick={() => remove(index)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <details>
                <summary className="cursor-pointer text-sm">Почему здесь (необязательно)</summary>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <label className="grid gap-1 text-sm">
                    Комментарий · RU
                    <Textarea
                      rows={2}
                      maxLength={300}
                      disabled={disabled}
                      {...register(`items.${index}.noteRu`)}
                    />
                  </label>
                  <label className="grid gap-1 text-sm">
                    Комментарий · BE
                    <Textarea
                      rows={2}
                      maxLength={300}
                      disabled={disabled}
                      {...register(`items.${index}.noteBe`)}
                    />
                  </label>
                </div>
              </details>
            </li>
          );
        })}
        {showDropPosition && drag.position && !drag.position.beforeId && (
          <li aria-hidden className="pointer-events-none absolute -bottom-2 left-0 right-0 h-1 rounded-full bg-primary" />
        )}
      </ol>
      {!fields.length && (
        <p className="rounded-lg bg-stone-50 p-4 text-sm text-text-muted dark:text-stone-400 dark:bg-white/5">
          Пока нет кофеен. Черновик можно сохранить пустым.
        </p>
      )}
      <div className="space-y-3 border-t border-border-light pt-4 dark:border-border-dark">
        <label className="grid gap-1 text-sm">
          Добавить опубликованную кофейню
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Название или адрес"
            maxLength={200}
            disabled={disabled || !canSearch}
          />
        </label>
        {!canSearch && <p className="text-sm">Сначала выберите город.</p>}
        {search.isError && (
          <LoadError
            message={getErrorMessage(search.error, 'Не удалось найти кофейни')}
            onRetry={() => void search.refetch()}
          />
        )}
        {search.isPending && canSearch && (
          <p role="status" className="text-sm">
            Поиск кофеен…
          </p>
        )}
        <ul className="max-h-72 overflow-y-auto divide-y divide-border-light dark:divide-border-dark">
          {search.data?.pages
            .flatMap((page) => page.items)
            .map((shop) => (
              <li key={shop.shopId} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium">{shop.name}</p>
                  <p className="text-xs text-text-muted dark:text-stone-400">
                    {shop.cityName || 'Город не указан'}
                    {shop.address ? ` · ${shop.address}` : ''}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={disabled || selectedIds.has(shop.shopId) || items.length >= 50}
                  aria-label={`Добавить ${shop.name}`}
                  onClick={() => append({ ...shop, available: true, noteRu: '', noteBe: '' })}
                >
                  {selectedIds.has(shop.shopId) ? (
                    'Добавлена'
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      Добавить
                    </>
                  )}
                </Button>
              </li>
            ))}
        </ul>
        {search.data && !search.data.pages[0].items.length && (
          <p className="text-sm text-text-muted dark:text-stone-400">Ничего не найдено.</p>
        )}
        {search.hasNextPage && (
          <Button
            variant="secondary"
            loading={search.isFetchingNextPage}
            onClick={() => void search.fetchNextPage()}
          >
            Ещё кофейни
          </Button>
        )}
      </div>
    </Card>
  );
}
