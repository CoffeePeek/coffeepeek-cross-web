import { Input } from '@/src/components/ui/Input';
import React, { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useSearchParams, Link } from 'react-router-dom';
import { getPublishedShops, setPublishedShopVisibility, type PublishedShop } from '../api/admin';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { LoadError } from '../components/ui/LoadError';
import { Pagination } from '../components/ui/Pagination';
import { useToast } from '../contexts/ToastContext';
import {
  COFFEE_SHOP_STATUS_LABELS,
  coffeeShopStatusBadgeVariant,
} from '../constants/coffeeShopStatus';
import { FocusBadge } from '../components/shops/catalogControls';
import { coffeeWaveLabel } from '../constants/coffeeWave';
import { getErrorMessage } from '../utils/errors';
import { DataTable } from '../components/ui/DataTable';
import { ShopListFilters } from '../components/shops/ShopListFilters';
import { ShopListSort } from '../components/shops/ShopListSort';
import { publishedShopSortKeys, type PublishedShopSortKey, type ShopSortDirection } from '../api/shopListFilters';
import { emptyShopListFilters } from '../types/shopListFilters';
import { readShopListFilters, writeShopListFilters, shopListApiFilters, shopListPage, shopListSort, shopListDirection } from '../utils/shopListSearch';

const PAGE_SIZE = 20;
type SortKey = PublishedShopSortKey;
type SortDirection = ShopSortDirection;

const TYPE_OPTIONS = [
  { value: '', label: 'Все' },
  { value: 'Specialty', label: 'Specialty' },
  { value: 'CoffeeBar', label: 'Кофейня' },
  { value: 'Cafe', label: 'Кафе' },
] as const;

const SortHeader: React.FC<{
  sort: SortKey;
  sortKey: SortKey;
  sortDirection: SortDirection;
  onSort: (key: SortKey) => void;
  children: React.ReactNode;
}> = ({ sort, sortKey, sortDirection, onSort, children }) => {
  const active = sortKey === sort;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label={`Сортировать: ${String(children)}`}
      className="-ml-3 h-8 px-3 text-xs uppercase tracking-wide"
      onClick={() => onSort(sort)}
    >
      {children}
      <span aria-hidden className={active ? 'text-text-main dark:text-white' : 'text-text-muted dark:text-stone-400'}>
        {active ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}
      </span>
    </Button>
  );
};

export const PublishedShopsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = shopListPage(searchParams);
  const search = searchParams.get('search') ?? '';
  const sortKey = shopListSort(searchParams, publishedShopSortKeys, 'createdAtUtc');
  const sortDirection = shopListDirection(searchParams);
  const filters = readShopListFilters(searchParams, 'published');
  const type = filters.type;
  const [localSearch, setLocalSearch] = useState(search);
  const { showToast } = useToast();
  const qc = useQueryClient();

  useEffect(() => { setLocalSearch(search); }, [search]);

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['admin', 'published-shops', { page, search, sortKey, sortDirection, filters }],
    queryFn: ({ signal }) =>
      getPublishedShops({
        ...shopListApiFilters(filters, 'published'),
        page,
        pageSize: PAGE_SIZE,
        search: search || undefined,
        sortBy: sortKey,
        sortDirection,
      }, signal).then((r) => r.data),
  });

  const visibilityMutation = useMutation({
    mutationFn: ({ id, hidden }: { id: string; hidden: boolean }) =>
      setPublishedShopVisibility(id, hidden),
    onSuccess: (_response, { hidden }) => {
      qc.invalidateQueries({ queryKey: ['admin', 'published-shops'] });
      qc.invalidateQueries({ queryKey: ['browse'] });
      showToast(hidden ? 'Кофейня скрыта из приложения' : 'Кофейня снова видна в приложении', 'success');
    },
    onError: (err) => showToast(getErrorMessage(err, 'Не удалось изменить видимость'), 'error'),
  });

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const setSort = (key: SortKey, direction: SortDirection) => {
    const next = new URLSearchParams(searchParams);
    next.set('sort', key);
    next.set('direction', direction);
    next.delete('dir');
    next.delete('page');
    setSearchParams(next);
  };
  const toggleSort = (key: SortKey) => setSort(key, sortKey === key && sortDirection === 'asc' ? 'desc' : 'asc');

  const sortProps = useMemo(() => ({ sortKey, sortDirection, onSort: toggleSort }), [sortKey, sortDirection, toggleSort]);
  const columns = useMemo<ColumnDef<PublishedShop>[]>(() => [
    {
      accessorKey: 'name',
      header: () => <SortHeader sort="name" {...sortProps}>Название</SortHeader>,
      cell: ({ row }) => <div><div className="flex flex-wrap items-center gap-2"><Link to={`/published-shops/${row.original.id}`} className="font-medium hover:text-primary">{row.original.name}</Link>{row.original.isHidden && <Badge variant="rejected">Скрыта</Badge>}</div><p className="mt-1 text-xs text-text-muted dark:text-stone-400">{row.original.location?.address || 'Адрес не указан'}</p></div>,
      meta: { headerClassName: 'pl-5', className: 'pl-5' },
    },
    { accessorKey: 'coffeeFocus', header: () => <SortHeader sort="coffeeFocus" {...sortProps}>Фокус</SortHeader>, cell: ({ row }) => <FocusBadge focus={row.original.coffeeFocus} /> },
    { accessorKey: 'coffeeWave', header: 'Волна', cell: ({ row }) => <span className="whitespace-nowrap text-sm">{coffeeWaveLabel(row.original.coffeeWave)}</span> },
    { accessorKey: 'dataCompletenessScore', header: () => <SortHeader sort="dataCompletenessScore" {...sortProps}>Заполненность</SortHeader>, cell: ({ row }) => <Badge variant="info">{row.original.dataCompletenessScore}%</Badge> },
    { accessorKey: 'status', header: () => <SortHeader sort="status" {...sortProps}>Статус</SortHeader>, cell: ({ row }) => <Badge variant={coffeeShopStatusBadgeVariant(row.original.status)}>{COFFEE_SHOP_STATUS_LABELS[row.original.status]}</Badge> },
    { accessorKey: 'createdAtUtc', header: () => <SortHeader sort="createdAtUtc" {...sortProps}>Создана</SortHeader>, cell: ({ row }) => <span className="text-xs text-text-muted dark:text-stone-400">{new Date(row.original.createdAtUtc).toLocaleDateString('ru')}</span> },
    {
      id: 'actions',
      header: 'Действия',
      cell: ({ row }) => <div className="flex justify-end gap-1"><Button variant="ghost" size="sm" loading={visibilityMutation.isPending && visibilityMutation.variables?.id === row.original.id} onClick={() => visibilityMutation.mutate({ id: row.original.id, hidden: !row.original.isHidden })}>{row.original.isHidden ? 'Показать' : 'Скрыть'}</Button><Button asChild variant="ghost" size="sm"><Link to={`/published-shops/${row.original.id}`}>Редактировать</Link></Button></div>,
      meta: { headerClassName: 'text-right pr-5', className: 'text-right pr-5' },
    },
  ], [sortProps, visibilityMutation]);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-text-main dark:text-white">Все кофейни</h2>
          <p className="text-sm text-text-muted dark:text-stone-400 font-body mt-0.5">
            Управление созданными и опубликованными кофейнями
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary"><Link to="/published-shops/temporary-covers">Предпросмотр обложек</Link></Button>
          <Button asChild><Link to="/published-shops/new">Добавить кофейню</Link></Button>
        </div>
      </div>

      <section aria-label="Поиск и фильтры кофеен" className="rounded-xl border border-border-light bg-white shadow-sm dark:border-border-dark dark:bg-surface-dark">
        <div className="flex flex-wrap items-center gap-3 p-3">
          <div role="group" aria-label="Тип заведения" className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
            {TYPE_OPTIONS.map(option => (
              <Button
                key={option.value || 'all'}
                type="button"
                size="sm"
                variant={type === option.value ? 'primary' : 'secondary'}
                aria-pressed={type === option.value}
                className="min-h-11 whitespace-normal px-2 leading-snug sm:min-h-9 sm:whitespace-nowrap sm:px-3"
                onClick={() => setParam('type', option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>
          <div className="flex min-w-0 flex-1 basis-full flex-wrap items-center gap-2 xl:basis-auto">
            <form role="search" aria-label="Поиск кофеен" onSubmit={event => {
              event.preventDefault();
              setParam('search', localSearch);
            }} className="flex min-w-[min(100%,16rem)] flex-1 items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Input
                  type="search"
                  aria-label="Поиск кофеен по названию или адресу"
                  maxLength={100}
                  value={localSearch}
                  onChange={event => setLocalSearch(event.target.value)}
                  placeholder="Название или адрес…"
                  className="h-11 w-full pr-10 sm:h-9 [&::-webkit-search-cancel-button]:appearance-none"
                />
                {(localSearch || search) && <Button type="button" variant="ghost" size="icon"
                  aria-label="Очистить поиск" className="absolute right-0.5 top-1/2 h-8 w-8 -translate-y-1/2"
                  onClick={event => {
                    const input = event.currentTarget.parentElement?.querySelector('input');
                    setLocalSearch('');
                    setParam('search', '');
                    input?.focus();
                  }}><X className="h-4 w-4" aria-hidden /></Button>}
              </div>
              <Button type="submit" variant="secondary" size="sm" className="min-h-11 sm:min-h-9">
                <Search className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">Найти</span><span className="sr-only sm:hidden">Найти</span>
              </Button>
            </form>
            <ShopListFilters mode="published" value={filters}
              onApply={value => setSearchParams(writeShopListFilters(searchParams, value, 'published'))}
              onReset={() => setSearchParams(writeShopListFilters(searchParams, { ...emptyShopListFilters, type }, 'published'))} />
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-border-light px-3 py-2 dark:border-border-dark sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <p role="status" className="text-sm text-text-muted dark:text-stone-400">{isFetching ? 'Загружаем кофейни…' : `Найдено: ${data?.totalCount ?? 0}`}</p>
          <ShopListSort id="published-shop-sort" value={sortKey} direction={sortDirection}
            options={[
              { value: 'createdAtUtc', label: 'Дата создания' },
              { value: 'name', label: 'Название' },
              { value: 'coffeeFocus', label: 'Тип заведения' },
              { value: 'dataCompletenessScore', label: 'Заполненность' },
              { value: 'status', label: 'Рабочий статус' },
              { value: 'rating', label: 'Рейтинг' },
              { value: 'distance', label: 'Расстояние', disabled: !filters.latitude || !filters.longitude },
            ]}
            onChange={key => setSort(key, key === 'name' || key === 'distance' ? 'asc' : 'desc')}
            onDirectionChange={direction => setSort(sortKey, direction)} />
        </div>
      </section>
      {isError && <LoadError message={getErrorMessage(error, data ? 'Не удалось обновить список кофеен. Показаны последние загруженные данные.' : 'Не удалось загрузить список кофеен.')} onRetry={() => void refetch()} retrying={isFetching} />}
      {(!isError || data) && <Card>
        <DataTable columns={columns} data={data?.items ?? []} loading={isLoading} emptyText="Кофейни не найдены" getRowId={(shop) => shop.id} />
        {data && data.totalPages > 1 && <div className="border-t border-border-light px-5 py-3 dark:border-border-dark"><Pagination page={page} totalPages={data.totalPages} onPageChange={(nextPage) => setParam('page', String(nextPage))} /></div>}
      </Card>}
    </div>
  );
};
