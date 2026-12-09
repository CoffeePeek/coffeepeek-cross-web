import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { getCatalogCities } from '../api/catalogs';
import {
  commandEditorialCollection,
  listEditorialCollections,
  type EditorialFilters,
  type EditorialSummary,
} from '../api/editorialCollections';
import { editorialOperationId, editorialStatusLabels } from '../utils/editorialCollections';
import { getErrorMessage } from '../utils/errors';
import { useToast } from '../contexts/ToastContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { DataTable } from '../components/ui/DataTable';
import { Input } from '../components/ui/Input';
import { NativeSelect } from '../components/ui/NativeSelect';
import { LoadError } from '../components/ui/LoadError';
import { Pagination } from '../components/ui/Pagination';
import { EditorialCoverImage } from '../components/editorial/EditorialCoverImage';

export function EditorialCollectionsPage() {
  const [filters, setFilters] = useState<EditorialFilters>({
    query: '',
    status: '',
    scope: '',
    cityId: '',
    page: 1,
    pageSize: 20,
  });
  const [queryText, setQueryText] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setQueryText(filters.query?.trim() || ''), 300);
    return () => window.clearTimeout(timer);
  }, [filters.query]);
  const requestFilters = { ...filters, query: queryText };
  const cities = useQuery({
    queryKey: ['catalog-cities'],
    queryFn: async () => (await getCatalogCities()).data,
    staleTime: 300_000,
  });
  const query = useQuery({
    queryKey: ['editorial-collections', requestFilters],
    queryFn: ({ signal }) => listEditorialCollections(requestFilters, signal),
  });
  const client = useQueryClient();
  const { showToast } = useToast();
  const operation = useRef<{ signature: string; id: string } | undefined>(undefined);
  const mutation = useMutation({
    mutationFn: async (row: EditorialSummary) => {
      const command = row.status === 'Hidden' ? 'show' : 'hide';
      operation.current = editorialOperationId(
        operation.current,
        JSON.stringify([row.id, command, row.revision]),
      );
      return commandEditorialCollection(row.id, command, row.revision, operation.current.id);
    },
    onSuccess: (data) => {
      operation.current = undefined;
      showToast(
        data.status === 'Hidden' ? 'Подборка скрыта' : 'Показана последняя опубликованная версия',
        'success',
      );
      void client.invalidateQueries({ queryKey: ['editorial-collections'] });
    },
    onError: (error) => {
      showToast(getErrorMessage(error, 'Не удалось изменить видимость'), 'error');
      void query.refetch();
    },
  });
  function change(values: Partial<EditorialFilters>) {
    setFilters((current) => ({ ...current, ...values, page: 1 }));
  }
  const columns = useMemo<ColumnDef<EditorialSummary>[]>(() => [
    {
      id: 'cover',
      header: 'Обложка',
      cell: ({ row }) => (
        <div className="w-24 overflow-hidden rounded-md">
          <EditorialCoverImage url={row.original.cover?.thumbnailUrl || row.original.cover?.url} />
        </div>
      ),
    },
    {
      id: 'title',
      header: 'Подборка',
      cell: ({ row }) => (
        <div className="min-w-40">
          <Link
            className="font-medium text-primary hover:underline"
            to={`/editorial-collections/${row.original.id}`}
          >
            {row.original.titleRu}
          </Link>
          <p className="text-xs text-text-muted dark:text-stone-400">
            {row.original.scope === 'Global' ? 'Все города' : row.original.cityName || 'Город не указан'}
          </p>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Статус',
      cell: ({ row }) => (
        <div className="space-y-1">
          <Badge
            variant={
              row.original.status === 'Published'
                ? 'approved'
                : row.original.status === 'Draft'
                  ? 'pending'
                  : 'default'
            }
          >
            {editorialStatusLabels[row.original.status]}
          </Badge>
          {row.original.hasUnpublishedChanges && (
            <p className="text-xs text-amber-800 dark:text-amber-300">Неопубликованные правки</p>
          )}
        </div>
      ),
    },
    {
      id: 'count',
      header: 'Кофейни',
      cell: ({ row }) => (
        <span title="Доступно / всего">
          {row.original.visibleShopCount} / {row.original.totalShopCount}
        </span>
      ),
    },
    { accessorKey: 'sortOrder', header: 'Приоритет' },
    {
      id: 'updated',
      header: 'Изменено',
      cell: ({ row }) => (
        <div className="text-xs">
          <p>{new Date(row.original.updatedAtUtc).toLocaleString('ru-RU')}</p>
          <p className="text-text-muted dark:text-stone-400">Сотрудник {row.original.updatedBy.slice(0, 8)}</p>
        </div>
      ),
    },
    {
      id: 'actions',
      header: 'Действия',
      cell: ({ row }) => (
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" asChild>
            <Link to={`/editorial-collections/${row.original.id}`}>Открыть</Link>
          </Button>
          {row.original.status !== 'Draft' && (
            <Button
              variant="secondary"
              size="sm"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate(row.original)}
            >
              {row.original.status === 'Hidden' ? 'Показать' : 'Скрыть'}
            </Button>
          )}
        </div>
      ),
    },
  ], [mutation]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Подборки CoffeePeek</h1>
          <p className="mt-1 text-sm text-text-muted dark:text-stone-400">
            Редакционные подборки кофеен. Сохраняйте черновики и публикуйте готовые версии.
          </p>
        </div>
        <Button asChild>
          <Link to="/editorial-collections/new">
            <Plus className="h-4 w-4" />
            Создать подборку
          </Link>
        </Button>
      </div>
      <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <label className="grid gap-1 text-sm">
          Поиск
          <Input
            value={filters.query}
            onChange={(event) => change({ query: event.target.value })}
            placeholder="Название подборки"
            maxLength={200}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Статус
          <NativeSelect
            value={filters.status}
            onChange={(event) => change({ status: event.target.value as EditorialFilters['status'] })}
          >
            <option value="">Все статусы</option>
            <option value="Draft">Черновики</option>
            <option value="Published">Опубликованные</option>
            <option value="Hidden">Скрытые</option>
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-sm">
          География
          <NativeSelect
            value={filters.scope}
            onChange={(event) =>
              change({ scope: event.target.value as EditorialFilters['scope'], cityId: '' })
            }
          >
            <option value="">Все подборки</option>
            <option value="City">Городские</option>
            <option value="Global">Общие</option>
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-sm">
          Город
          <NativeSelect
            value={filters.cityId}
            disabled={filters.scope === 'Global' || cities.isPending}
            onChange={(event) =>
              change({ cityId: event.target.value, scope: event.target.value ? 'City' : filters.scope })
            }
          >
            <option value="">Все города</option>
            {cities.data?.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}
              </option>
            ))}
          </NativeSelect>
        </label>
      </Card>
      {cities.isError && (
        <LoadError message="Не удалось загрузить список городов" onRetry={() => void cities.refetch()} />
      )}
      {query.isError ? (
        <LoadError
          message={getErrorMessage(query.error, 'Не удалось загрузить подборки')}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <Card className="overflow-hidden">
          <DataTable
            columns={columns}
            data={query.data?.items ?? []}
            loading={query.isPending}
            emptyText="Подборки не найдены"
            getRowId={(row) => row.id}
          />
        </Card>
      )}
      {query.data && (
        <>
          <p className="text-sm text-text-muted dark:text-stone-400">Всего: {query.data.totalItems}</p>
          <Pagination
            page={filters.page}
            totalPages={query.data.totalPages}
            onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
          />
        </>
      )}
    </div>
  );
}
