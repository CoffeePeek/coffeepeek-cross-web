import { PublishedShopLink } from '../components/PublishedShopLink';
import { useEffect, useMemo, useState } from 'react';
import { Flag, MessageSquareText, Star, Trash2, ShieldCheck, X, ArrowUpRight, RefreshCw, Clock } from 'lucide-react';
import { Badge, type BadgeVariant } from '../components/ui/Badge';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useSearchParams } from 'react-router-dom';
import { getCheckInReports, getCheckInReport, resolveCheckInReport, type CheckInReport } from '../api/checkInReports';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Pagination } from '../components/ui/Pagination';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../components/ui/Dialog';
import { useToast } from '../contexts/ToastContext';
import { moderationQueueRefresh } from '../lib/queryClient';
import { getErrorMessage } from '../utils/errors';
import { checkInDate, checkInKind, homeRecipe } from '../utils/checkInKind';

const statuses = [
  { value: 'Pending', label: 'Ожидают решения' },
  { value: 'Dismissed', label: 'Отклонены' },
  { value: 'CheckInDeleted', label: 'Чекин удалён' },
];
const labels = ['Ожидает решения', 'Жалоба отклонена', 'Чекин удалён'];
const variants: BadgeVariant[] = ['pending', 'default', 'rejected'];
const date = (value: string | null) => value ? new Date(value).toLocaleString('ru-RU') : '—';

export function CheckInReportsPage() {
  const [params, setParams] = useSearchParams();
  const rawStatus = params.get('status') ?? 'Pending';
  const status = statuses.some(item => item.value === rawStatus) ? rawStatus : 'Pending';
  const rawPage = Number(params.get('page') ?? 1);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const [selected, setSelected] = useState<string | null>(null);
  const [decision, setDecision] = useState<boolean | null>(null);
  const qc = useQueryClient();
  const { showToast } = useToast();
  const list = useQuery({
    ...moderationQueueRefresh,
    queryKey: ['admin', 'check-in-reports', status, page],
    queryFn: ({ signal }) => getCheckInReports(status, page, { signal }).then(r => r.data),
    gcTime: 0,
  });
  const detail = useQuery({ queryKey: ['admin', 'check-in-reports', 'detail', selected], queryFn: () => getCheckInReport(selected!).then(r => r.data), enabled: !!selected, staleTime: 0, gcTime: 0, refetchOnWindowFocus: true });
  const resolution = useMutation({
    mutationFn: ({ id, deleteCheckIn }: { id: string; deleteCheckIn: boolean }) => resolveCheckInReport(id, deleteCheckIn),
    onSuccess: () => {
      showToast('Решение сохранено', 'success');
      setDecision(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'check-in-reports'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'moderation', 'checkIns'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'stats'] });
      void qc.invalidateQueries({ queryKey: ['browse'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'published-shops'] });
    },
    onError: err => {
      setDecision(null);
      if ((err as { status?: number }).status === 409) {
        showToast('Жалоба или чекин изменились. Проверьте обновлённые данные и повторите решение.', 'error');
        void qc.invalidateQueries({ queryKey: ['admin', 'check-in-reports'] });
      } else showToast(getErrorMessage(err, 'Не удалось сохранить решение'), 'error');
    },
  });
  const changePage = (nextPage: number) => { const next = new URLSearchParams(params); next.set('page', String(nextPage)); setParams(next); };
  useEffect(() => {
    if (list.data && !list.isFetching && page > 1 && !list.data.items.length) changePage(page - 1);
  }, [list.data, list.isFetching, page]);
  useEffect(() => { setDecision(null); }, [detail.data]);
  const columns = useMemo<ColumnDef<CheckInReport>[]>(() => [
    { accessorKey: 'text', header: 'Причина жалобы', cell: ({ row }) => <div className="flex max-w-lg items-start gap-3"><span className="rounded-lg bg-amber-500/10 p-2 text-amber-600"><Flag className="h-4 w-4" /></span><div><p className="line-clamp-2 whitespace-pre-wrap break-words font-medium">{row.original.text}</p><p className="mt-1 text-xs text-text-muted">Чекин #{row.original.checkInId?.slice(0, 8) ?? 'недоступен'}</p></div></div> },
    { accessorKey: 'status', header: 'Статус', cell: ({ row }) => <Badge variant={variants[row.original.status]}>{labels[row.original.status]}</Badge> },
    { accessorKey: 'createdAtUtc', header: 'Получена', cell: ({ row }) => <span className="text-sm text-text-muted">{date(row.original.createdAtUtc)}</span> },
    { id: 'actions', cell: ({ row }) => <Button size="sm" variant={row.original.status === 0 ? 'primary' : 'secondary'} onClick={() => { setSelected(row.original.id); setDecision(null); }}>{row.original.status === 0 ? 'Рассмотреть' : 'Посмотреть'}<ArrowUpRight className="h-4 w-4" /></Button> },
  ], []);
  const report = detail.data?.report;
  const checkIn = detail.data?.checkIn;
  const kind = checkIn ? checkInKind(checkIn) : 'Unknown';
  const recipe = checkIn ? homeRecipe(checkIn) : null;
  const ratingCoffee = checkIn?.ratingCoffee;
  const ratingService = checkIn?.ratingService;
  const ratingPlace = checkIn?.ratingPlace;
  const hasRating = typeof ratingCoffee === 'number' && typeof ratingService === 'number' && typeof ratingPlace === 'number';
  const averageRating = kind === 'Shop' && hasRating ? (ratingCoffee + ratingService + ratingPlace) / 3 : null;
  return <div className="mx-auto w-full max-w-[1600px] space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><div className="mb-2 flex items-center gap-3"><span className="rounded-xl bg-primary/15 p-2.5 text-amber-600 dark:text-primary"><Flag className="h-5 w-5" /></span><h2 className="font-display text-2xl font-bold">Жалобы на чекины</h2></div><p className="text-sm text-text-muted">Проверьте сообщение пользователя и решите, стоит ли удалять чекин.</p></div>
      <Button variant="secondary" disabled={list.isFetching} onClick={() => void qc.invalidateQueries({ queryKey: ['admin', 'check-in-reports'] })}><RefreshCw className={`h-4 w-4 ${list.isFetching ? 'animate-spin' : ''}`} />Обновить</Button>
    </div>
    <div className="flex flex-wrap gap-2">{statuses.map(item => <Button key={item.value} size="sm" variant={status === item.value ? 'primary' : 'secondary'} onClick={() => { const next = new URLSearchParams(); next.set('status', item.value); setParams(next); }}>{item.label}</Button>)}</div>
    {list.error ? <p role="alert">{getErrorMessage(list.error, 'Не удалось загрузить жалобы')}</p> : <Card>
      <div className="flex items-center justify-between border-b border-border-light px-5 py-4 dark:border-border-dark"><h3 className="font-semibold">{statuses.find(item => item.value === status)?.label}</h3><span className="text-sm text-text-muted">{list.data?.totalCount ?? 0} жалоб</span></div>
      <DataTable columns={columns} data={list.data?.items ?? []} loading={list.isLoading} emptyText="Жалоб в этом разделе пока нет" getRowId={item => item.id} />
      {list.data && <div className="border-t border-border-light p-4 dark:border-border-dark"><Pagination page={list.data.page} totalPages={Math.max(1, Math.ceil(list.data.totalCount / list.data.pageSize))} onPageChange={changePage} /></div>}
    </Card>}
    <Dialog open={!!selected} onOpenChange={open => { if (!open && !resolution.isPending) { setSelected(null); setDecision(null); } }}>
      <DialogContent className="flex max-w-3xl flex-col gap-0 overflow-hidden p-0">
        <div className="shrink-0 border-b border-border-light px-6 py-5 dark:border-border-dark">
          <div className="mb-2 flex items-center gap-2 pr-6"><DialogTitle>Рассмотрение жалобы</DialogTitle>{report && <Badge variant={variants[report.status]}>{labels[report.status]}</Badge>}</div>
          <DialogDescription>Сравните причину жалобы с содержанием чекина.</DialogDescription>
        </div>
        {detail.isLoading || (detail.isFetching && !report) ? <p className="p-6">Загрузка…</p> : detail.error ? <div className="p-6" role="alert">{getErrorMessage(detail.error, 'Не удалось загрузить жалобу')} <Button variant="secondary" onClick={() => void detail.refetch()}>Повторить</Button></div> : report && <>
          <div className="min-h-0 space-y-5 overflow-y-auto px-6 py-5">
            <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-500/20 dark:bg-amber-500/10">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300"><Flag className="h-4 w-4" />Причина жалобы</h3><span className="flex items-center gap-1 text-xs text-text-muted"><Clock className="h-3.5 w-3.5" />{date(report.createdAtUtc)}</span></div>
              <p className="whitespace-pre-wrap break-words text-base leading-relaxed">{report.text}</p>
            </section>
            {checkIn ? <section className="rounded-2xl border border-border-light p-5 dark:border-border-dark">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold text-text-muted"><MessageSquareText className="h-4 w-4" />Чекин пользователя · {kind === 'Home' ? 'Дома' : kind === 'Shop' ? 'В кофейне' : 'Тип не указан'}</h3>{kind === 'Shop' && checkIn.shopId && <PublishedShopLink className="flex items-center gap-1 text-sm font-medium text-amber-700 hover:underline dark:text-primary" shopId={checkIn.shopId}>Открыть кофейню<ArrowUpRight className="h-4 w-4" /></PublishedShopLink>}</div>
              <div className="mb-4 flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-full bg-stone-100 text-lg font-bold dark:bg-white/10">{(checkIn.username || '?').charAt(0).toUpperCase()}</span><div><p className="font-semibold">{checkIn.username || 'Пользователь'}</p>{kind === 'Home' ? <p className="flex items-center gap-1 text-sm text-text-muted">{recipe?.tasteScore == null ? 'Без оценки' : <><Star className="h-3.5 w-3.5 fill-primary text-primary" />{recipe.tasteScore}/5 · Вкус</>}</p> : averageRating === null ? <p className="text-sm text-text-muted">Без оценки</p> : <p className="flex items-center gap-1 text-sm text-text-muted"><Star className="h-3.5 w-3.5 fill-primary text-primary" />{averageRating.toFixed(1)}<span>· Средняя оценка</span></p>}</div></div>
              {kind === 'Home' && <div className="mb-4 rounded-xl bg-stone-50 p-3 text-sm dark:bg-white/5"><p className="font-semibold">Кофе дома · {checkInDate(checkIn)}</p><p className="mt-1 text-text-muted">{[recipe?.beanName, recipe?.brewMethodCode, recipe?.doseGrams != null ? `${recipe.doseGrams} г` : '', recipe?.brewDurationSeconds != null ? `${recipe.brewDurationSeconds} с` : ''].filter(Boolean).join(' · ') || 'Без деталей рецепта'}</p></div>}
              <p className="whitespace-pre-wrap break-words leading-relaxed text-stone-600 dark:text-stone-300">{checkIn.text}</p>
              {kind === 'Shop' && hasRating && <div className="mt-5 grid grid-cols-3 gap-2">{[['Кофе', ratingCoffee], ['Сервис', ratingService], ['Аура', ratingPlace]].map(([label, rating]) => <div key={label} className="rounded-xl bg-stone-50 px-3 py-2.5 text-center dark:bg-white/5"><p className="text-xs text-text-muted">{label}</p><p className="mt-1 font-semibold">{rating}<span className="text-xs font-normal text-text-muted"> / 5</span></p></div>)}</div>}
              {checkIn.deletedAtUtc && <p className="mt-4 text-sm text-red-500">Чекин уже удалён</p>}
              {!checkIn.isPubliclyVisible && <p className="mt-2 text-sm text-text-muted">Чекин скрыт из публичной выдачи</p>}
            </section> : <p className="rounded-2xl border p-5 text-text-muted">Чекин недоступен</p>}
            {report.status !== 0 && <div className="flex items-start gap-3 rounded-xl bg-stone-50 p-4 dark:bg-white/5"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /><div><p className="font-semibold">{report.status === 2 ? 'Жалоба принята. Чекин удалён.' : 'Жалоба отклонена. Чекин сохранён.'}</p><p className="mt-1 text-sm text-text-muted">Решение принято {date(report.resolvedAtUtc)}</p></div></div>}
            <details className="text-xs text-text-muted"><summary className="min-h-8 cursor-pointer">Технические сведения</summary><dl className="mt-2 grid gap-2 break-all"><div><dt>Жалоба</dt><dd>{report.id}</dd></div><div><dt>Чекин</dt><dd>{report.checkInId}</dd></div><div><dt>Заявитель</dt><dd>{report.reportedByUserId}</dd></div><div><dt>Автор чекина</dt><dd>{checkIn?.userId ?? 'Недоступен'}</dd></div>{report.resolvedByAdminId && <div><dt>Администратор</dt><dd>{report.resolvedByAdminId}</dd></div>}</dl></details>
          </div>
          <div className="shrink-0 border-t border-border-light bg-stone-50 px-6 py-4 dark:border-border-dark dark:bg-white/5">
            {report.status === 0 ? decision === null ? <div className="space-y-3"><p className="text-xs text-text-muted">Принять жалобу — удалить чекин. Отклонить — оставить чекин опубликованным.</p><div className="flex flex-col gap-2 sm:flex-row"><Button variant="danger" className="min-h-11 flex-1" onClick={() => setDecision(true)} disabled={!checkIn || resolution.isPending || detail.isFetching}><Trash2 className="h-4 w-4" />Принять и удалить чекин</Button><Button variant="secondary" className="min-h-11 flex-1" onClick={() => setDecision(false)} disabled={resolution.isPending || detail.isFetching}><X className="h-4 w-4" />Отклонить жалобу</Button></div></div> : <div className="space-y-3"><p className="font-semibold">{decision ? 'Подтвердить удаление чекина?' : 'Отклонить жалобу?'}</p><p className="text-sm text-text-muted">{decision ? 'Чекин будет скрыт. Остальные жалобы на него останутся в очереди.' : 'Чекин останется опубликованным. Изменить решение после сохранения нельзя.'}</p><div className="flex flex-col gap-2 sm:flex-row"><Button variant={decision ? 'danger' : 'primary'} className="min-h-11 flex-1" disabled={resolution.isPending || detail.isFetching} onClick={() => { if (!resolution.isPending) resolution.mutate({ id: report.id, deleteCheckIn: decision }); }}>{resolution.isPending ? 'Сохранение…' : decision ? 'Да, удалить чекин' : 'Да, отклонить жалобу'}</Button><Button variant="secondary" className="min-h-11" disabled={resolution.isPending} onClick={() => setDecision(null)}>Назад</Button></div></div> : <Button variant="secondary" className="min-h-11 w-full sm:w-auto" onClick={() => setSelected(null)}>Закрыть</Button>}
          </div>
        </>}
      </DialogContent>
    </Dialog>
  </div>;
}
