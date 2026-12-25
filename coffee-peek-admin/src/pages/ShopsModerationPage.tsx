import { DataTable } from '@/src/components/ui/DataTable';
import { Input } from '@/src/components/ui/Input';
import type { ColumnDef } from '@tanstack/react-table';
import React, { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams, Link } from 'react-router-dom';
import {
  getModerationShops,
  approveShop,
  rejectShop,
  ModerationStatus,
} from '../api/admin';
import { useToast } from '../contexts/ToastContext';
import { Badge, statusToBadgeVariant, statusLabels } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { LoadError } from '../components/ui/LoadError';
import { Pagination } from '../components/ui/Pagination';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { getErrorMessage } from '../utils/errors';
import { ShopListFilters } from '../components/shops/ShopListFilters';
import { ShopListSort } from '../components/shops/ShopListSort';
import { moderationShopSortKeys, type ModerationShopSortKey, type ShopSortDirection } from '../api/shopListFilters';
import { emptyShopListFilters } from '../types/shopListFilters';
import { coffeeWaveLabel } from '../constants/coffeeWave';
import { readShopListFilters, writeShopListFilters, shopListApiFilters, shopListPage, shopListSort, shopListDirection } from '../utils/shopListSearch';

const PAGE_SIZE = 15;
type SortKey = ModerationShopSortKey;
type SortDir = ShopSortDirection;
type ModerationShop = Awaited<ReturnType<typeof getModerationShops>>['data']['items'][number];

const STATUS_OPTIONS: { value: ModerationStatus | ''; label: string }[] = [
  { value: '', label: 'Все' },
  { value: 'Pending', label: 'На модерации' },
  { value: 'Approved', label: 'Одобренные' },
  { value: 'Rejected', label: 'Отклонённые' },
];

const SortButton: React.FC<{
  label: string;
  column: SortKey;
  sortKey: SortKey | '';
  sortDir: SortDir;
  onSort: (column: SortKey) => void;
}> = ({ label, column, sortKey, sortDir, onSort }) => (
  <button
    type="button"
    onClick={() => onSort(column)}
    aria-label={`Сортировать: ${label}`}
    className="inline-flex items-center gap-1 text-xs font-medium text-text-muted dark:text-stone-400 hover:text-text-main dark:hover:text-white font-body"
  >
    {label}
    <span className="text-[10px] leading-none w-2.5" aria-hidden="true">
      {sortKey === column ? (sortDir === 'asc' ? '▲' : '▼') : ''}
    </span>
  </button>
);

export const ShopsModerationPage: React.FC = () => {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const status = (searchParams.get('status') ?? '') as ModerationStatus | '';
  const page = shopListPage(searchParams);
  const search = searchParams.get('search') ?? '';
  const sortKey = shopListSort(searchParams, moderationShopSortKeys, 'createdAtUtc');
  const sortDir = shopListDirection(searchParams);
  const filters = readShopListFilters(searchParams, 'moderation');

  const [pendingAction, setPendingAction] = useState<{ id: string; name: string; type: 'approve' | 'reject' } | null>(null);
  const [localSearch, setLocalSearch] = useState(search);

  useEffect(() => { setLocalSearch(search); }, [search]);

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['admin', 'moderation', 'shops', { status, page, search, sortKey, sortDir, filters }],
    queryFn: ({ signal }) =>
      getModerationShops({
        ...shopListApiFilters(filters, 'moderation'),
        status: status || undefined,
        page,
        pageSize: PAGE_SIZE,
        search: search || undefined,
        sortBy: sortKey,
        sortDirection: sortDir,
      }, signal).then((r) => r.data),
  });

  const approveMutation = useMutation({
    mutationFn: ({ id, comment }: { id: string; comment?: string }) =>
      approveShop(id, comment ? { comment } : undefined),
    onSuccess: () => {
      showToast('Кофейня одобрена', 'success');
      qc.invalidateQueries({ queryKey: ['admin', 'moderation', 'shops'] });
      setPendingAction(null);
    },
    onError: (err) => showToast(getErrorMessage(err, 'Ошибка'), 'error'),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, comment }: { id: string; comment?: string }) =>
      rejectShop(id, comment ? { comment } : undefined),
    onSuccess: () => {
      showToast('Кофейня отклонена', 'success');
      qc.invalidateQueries({ queryKey: ['admin', 'moderation', 'shops'] });
      setPendingAction(null);
    },
    onError: (err) => showToast(getErrorMessage(err, 'Ошибка'), 'error'),
  });

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  // After acting on the last item of page N>1 the page becomes empty — step back instead of stranding the user.
  useEffect(() => {
    if (data && page > 1 && !data.items.length) {
      const next = new URLSearchParams(searchParams);
      next.set('page', String(page - 1));
      setSearchParams(next, { replace: true });
    }
  }, [data, page, searchParams, setSearchParams]);

  const setSort = (column: SortKey, direction: SortDir) => {
    const next = new URLSearchParams(searchParams);
    next.set('sort', column);
    next.set('direction', direction);
    next.delete('dir');
    next.delete('page');
    setSearchParams(next);
  };
  const handleSort = (column: SortKey) => setSort(column, sortKey === column && sortDir === 'asc' ? 'desc' : 'asc');

  const columns = useMemo<ColumnDef<ModerationShop>[]>(() => [
    {
      id: 'photo',
      header: '',
      meta: { className: 'w-16' },
      cell: ({ row }) => row.original.photos?.[0] ? <img src={row.original.photos[0].fullUrl} alt="" className="h-12 w-12 rounded-lg border border-border-light object-cover dark:border-border-dark" /> : <div className="h-12 w-12 rounded-lg border border-border-light bg-gray-100 dark:border-border-dark dark:bg-white/5" />,
    },
    {
      id: 'name',
      header: () => <SortButton label="Название" column="name" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />,
      cell: ({ row }) => <><Link to={`/shops/${row.original.id}`} className="font-body font-medium text-text-main transition-colors hover:text-primary dark:text-white">{row.original.name}</Link><p className="mt-1 font-body text-xs text-text-muted dark:text-stone-400">{row.original.photos?.length ? `${row.original.photos.length} фото` : 'Без фото'}</p></>,
      meta: { className: 'max-w-[200px]' },
    },
    { id: 'address', header: () => <SortButton label="Адрес" column="address" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />, cell: ({ row }) => <><span className="line-clamp-3">{row.original.address}</span>{row.original.status === 'Pending' && row.original.addressIsValidated === false && <span className="mt-1 block text-xs text-amber-800 dark:text-amber-300">Не подтверждён</span>}</>, meta: { mobileLabel: 'Адрес', className: 'max-w-[220px]' } },
    { id: 'coffeeWave', header: 'Волна', cell: ({ row }) => <span className="whitespace-nowrap">{coffeeWaveLabel(row.original.coffeeWave)}</span> },
    { id: 'description', header: () => <SortButton label="Описание" column="description" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />, cell: ({ row }) => <span className="line-clamp-3">{row.original.description || '—'}</span>, meta: { mobileLabel: 'Описание', className: 'max-w-[260px]' } },
    { id: 'completeness', header: () => <SortButton label="Заполненность" column="dataCompletenessScore" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />, cell: ({ row }) => <Badge variant="info">{row.original.dataCompletenessScore}%</Badge> },
    { id: 'status', header: () => <SortButton label="Статус" column="status" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />, cell: ({ row }) => <Badge variant={statusToBadgeVariant(row.original.status)}>{statusLabels[row.original.status]}</Badge> },
    { id: 'createdAtUtc', header: () => <SortButton label="Создана" column="createdAtUtc" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />, cell: ({ row }) => row.original.createdAtUtc ? new Date(row.original.createdAtUtc).toLocaleDateString('ru') : '—' },
    {
      id: 'actions',
      header: 'Действия',
      meta: { className: 'w-[7.25rem] align-top' },
      cell: ({ row }) => <div className="ml-auto flex w-[7.25rem] flex-col gap-1.5"><Button asChild variant="primary" size="sm" className="w-full whitespace-nowrap"><Link to={`/shops/${row.original.id}`}>Открыть</Link></Button>{row.original.status === 'Pending' && <><Button variant="success" size="sm" className="w-full whitespace-nowrap" onClick={() => setPendingAction({ id: row.original.id, name: row.original.name, type: 'approve' })}>Одобрить</Button><Button variant="danger" size="sm" className="w-full whitespace-nowrap" onClick={() => setPendingAction({ id: row.original.id, name: row.original.name, type: 'reject' })}>Отклонить</Button></>}</div>,
    },
  ], [sortKey, sortDir, handleSort]);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-4">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-text-main dark:text-white">Заявки на добавление кофеен</h2>
        <p className="text-sm text-text-muted dark:text-stone-400 font-body mt-0.5">
          {data ? `Кофейни, отправленные пользователями · Всего: ${data.totalCount}` : 'Загрузка...'}
        </p>
      </div>

      <section aria-label="Поиск и фильтры кофеен" className="rounded-xl border border-border-light bg-white shadow-sm dark:border-border-dark dark:bg-surface-dark">
        <div className="flex flex-wrap items-center gap-3 p-3">
          <div role="group" aria-label="Статус заявок" className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
            {STATUS_OPTIONS.map(option => (
              <Button
                key={option.value || 'all'}
                type="button"
                size="sm"
                variant={status === option.value ? 'primary' : 'secondary'}
                aria-pressed={status === option.value}
                className="min-h-11 whitespace-normal px-2 leading-snug sm:min-h-9 sm:whitespace-nowrap sm:px-3"
                onClick={() => setParam('status', option.value)}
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
            <ShopListFilters mode="moderation" value={filters}
              onApply={value => setSearchParams(writeShopListFilters(searchParams, value, 'moderation'))}
              onReset={() => setSearchParams(writeShopListFilters(searchParams, emptyShopListFilters, 'moderation'))} />
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-border-light px-3 py-2 dark:border-border-dark sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <p role="status" className="text-sm text-text-muted dark:text-stone-400">{isFetching ? 'Загружаем заявки…' : `Найдено: ${data?.totalCount ?? 0}`}</p>
          <ShopListSort id="moderation-shop-sort" value={sortKey} direction={sortDir}
            options={[
              { value: 'createdAtUtc', label: 'Дата создания' },
              { value: 'name', label: 'Название' },
              { value: 'address', label: 'Адрес' },
              { value: 'description', label: 'Описание' },
              { value: 'dataCompletenessScore', label: 'Заполненность' },
              { value: 'status', label: 'Статус заявки' },
              { value: 'distance', label: 'Расстояние', disabled: !filters.latitude || !filters.longitude },
            ]}
            onChange={key => setSort(key, key === 'createdAtUtc' ? 'desc' : 'asc')}
            onDirectionChange={direction => setSort(sortKey, direction)} />
        </div>
      </section>
      {isError && <LoadError message={getErrorMessage(error, data ? 'Не удалось обновить заявки. Показаны последние загруженные данные.' : 'Не удалось загрузить заявки на кофейни.')} onRetry={() => void refetch()} retrying={isFetching} />}
      {(!isError || data) && <Card>
        <DataTable telegramCards columns={columns} data={data?.items ?? []} loading={isLoading} emptyText="Кофейни не найдены" getRowId={(shop) => shop.id} />
      </Card>}
      {data && <Pagination page={page} totalPages={data.totalPages} onPageChange={(nextPage) => setParam('page', String(nextPage))} />}

      <ConfirmDialog
        isOpen={pendingAction?.type === 'approve'}
        title="Одобрить кофейню?"
        message={`«${pendingAction?.name ?? ''}» станет видна пользователям.`}
        confirmLabel="Одобрить"
        variant="success"
        withComment
        commentLabel="Комментарий (необязательно)"
        onConfirm={async (comment) => {
          if (pendingAction)
            await approveMutation.mutateAsync({ id: pendingAction.id, comment });
        }}
        onCancel={() => setPendingAction(null)}
      />

      <ConfirmDialog
        isOpen={pendingAction?.type === 'reject'}
        title="Отклонить кофейню?"
        message={`Укажите автору, почему отклонена «${pendingAction?.name ?? ''}».`}
        confirmLabel="Отклонить"
        variant="danger"
        withComment
        commentLabel="Причина отклонения"
        onConfirm={async (comment) => {
          if (pendingAction)
            await rejectMutation.mutateAsync({ id: pendingAction.id, comment });
        }}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};
