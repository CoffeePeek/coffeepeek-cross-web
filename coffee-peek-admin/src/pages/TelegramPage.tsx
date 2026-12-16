import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Bean, Camera, ChevronRight, CircleAlert, Coffee, ExternalLink, LayoutGrid, LogOut, MessageSquareWarning, Moon, RefreshCw, Sun } from 'lucide-react';
import { getShopChangeRequests } from '../api/shopChangeRequests';
import { useTheme } from '../contexts/ThemeContext';
import { useUser } from '../contexts/UserContext';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useModerationBadges } from '../hooks/useModerationBadges';
import { moderationQueueRefresh } from '../lib/queryClient';
import { telegramDestination } from '../utils/telegram';
import { sectionLabels, useEntityLabels } from './ShopChangeRequestsPage';
import { ShopChangeRequestDetailPage } from './ShopChangeRequestDetailPage';

const queues = [
  { path: '/shops', label: 'Кофейни', icon: Coffee },
  { path: '/roasters', label: 'Обжарщики', icon: Bean },
  { path: '/check-ins', label: 'Чекины', icon: Camera },
  { path: '/shop-reports', label: 'Неточности', icon: CircleAlert },
  { path: '/check-in-reports', label: 'Жалобы на чекины', icon: MessageSquareWarning, adminOnly: true },
];

function Queue() {
  const { isAdmin, isModerator } = useUser();
  const badges = useModerationBadges(isAdmin, isModerator);
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.min(10000, Math.trunc(Number(params.get('page'))) || 1));
  const query = useQuery({
    ...moderationQueueRefresh,
    queryKey: ['admin', 'shop-change-requests', 'telegram', page, isAdmin],
    queryFn: ({ signal }) => getShopChangeRequests({ page, pageSize: 8, status: 'Pending', includeShopSlug: !isAdmin || undefined }, signal).then(r => r.data),
  });
  const items = query.data?.items ?? [];
  const { shopNames, userNames } = useEntityLabels(items, !isAdmin);
  return (
    <>
      {isAdmin && (
        <a href="https://analcoc.vercel.app/telegram" rel="noreferrer"
          className="flex min-h-12 items-center gap-3 rounded-xl border border-border-light bg-white px-3 text-sm font-medium hover:border-primary focus-visible:outline-focus dark:border-border-dark dark:bg-surface-dark">
          <Coffee size={17} className="text-text-muted" aria-hidden="true" />
          <span className="flex-1">Кофейный радар</span>
          <ExternalLink size={16} className="text-text-muted" aria-hidden="true" />
        </a>
      )}
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Правки кофеен {query.data && <span className="text-text-muted">{query.data.totalItems}</span>}</h1>
        <Button size="icon" className="size-11" variant="ghost" aria-label="Обновить заявки" disabled={query.isFetching} onClick={() => void query.refetch()}>
          <RefreshCw className={query.isFetching ? 'size-4 animate-spin' : 'size-4'} />
        </Button>
      </div>
      {query.isError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">Не удалось обновить очередь. Обновите заявки ещё раз.</p>}
      <Card className="divide-y divide-border-light dark:divide-border-dark">
        {query.isLoading && <p role="status" className="p-4 text-sm">Загрузка заявок…</p>}
        {query.data && !items.length && <p className="p-4 text-sm text-text-muted">{page > 1 ? 'На этой странице больше нет заявок.' : 'Все правки проверены'}</p>}
        {items.map(item => (
          <Link key={item.id} to={'/telegram?request=' + encodeURIComponent(item.id) + '&page=' + page}
            className="flex items-center gap-2 p-4 hover:bg-primary/10 focus-visible:outline-focus">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-amber-900 dark:text-amber-300">{sectionLabels[item.section]}</span>
                <time dateTime={item.createdAtUtc} className="text-text-muted">{new Date(item.createdAtUtc).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
              </div>
              <p className="mt-1 font-semibold">{shopNames.get(item.shopId) || 'Изменение кофейни'}</p>
              <p className="truncate text-sm text-text-muted">{item.isApplying ? 'Применяется' : userNames.get(item.submittedByUserId) || 'На проверке'}</p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-text-muted" />
          </Link>
        ))}
      </Card>
      {(page > 1 || (query.data?.totalPages ?? 0) > 1) && <div className="flex items-center justify-between">
        <Button variant="secondary" disabled={page === 1} aria-label="Предыдущая страница" onClick={() => setParams({ page: String(page - 1) })}><ArrowLeft size={16} /></Button>
        <span className="text-sm">{page} / {query.data?.totalPages || '…'}</span>
        <Button variant="secondary" disabled={page >= (query.data?.totalPages ?? 0)} aria-label="Следующая страница" onClick={() => setParams({ page: String(page + 1) })}><ArrowRight size={16} /></Button>
      </div>}
      <h2 className="pt-3 font-semibold">Другие очереди</h2>
      <nav className="grid gap-2 sm:grid-cols-2" aria-label="Другие очереди">
        {queues.filter(q => !q.adminOnly || isAdmin).map(({ path, label, icon: Icon }) => (
          <Link key={path} to={path} className="flex min-h-12 items-center gap-3 rounded-xl border border-border-light bg-white px-3 text-sm font-medium hover:border-primary dark:border-border-dark dark:bg-surface-dark">
            <Icon size={17} className="text-text-muted" /> <span className="flex-1">{label}</span>
            {badges[path] > 0 && <span className="rounded-full bg-primary/20 px-2 py-0.5 text-xs">{badges[path]}</span>}
            <ChevronRight size={16} />
          </Link>
        ))}
      </nav>
    </>
  );
}

export default function TelegramPage() {
  const { search } = useLocation();
  const target = telegramDestination(search);
  const { isDark, toggleTheme } = useTheme();
  const [revision, setRevision] = useState(0);
  useEffect(() => { window.scrollTo(0, 0); }, [search, revision]);
  if (target.redirect) return <Navigate to={target.redirect} replace />;
  const page = Number(new URLSearchParams(search).get('page'));
  const back = page > 1 && Number.isSafeInteger(page) ? '/telegram?page=' + page : '/telegram';
  return (
    <main className="mx-auto min-h-[100dvh] max-w-2xl space-y-3 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] [overflow-wrap:anywhere]">
      <header className="flex items-center gap-1 border-b border-border-light pb-2 dark:border-border-dark">
        {target.request || target.invalid ?
          <Link className="mr-auto flex min-h-11 items-center gap-1 text-sm font-semibold" to={back} replace><ArrowLeft size={16} /> К заявкам</Link> :
          <strong className="mr-auto text-base">CoffeePeek</strong>}
        <Button asChild size="icon" variant="ghost" className="size-11"><Link to="/dashboard" aria-label="Открыть админку"><LayoutGrid size={18} /></Link></Button>
        <Button size="icon" variant="ghost" className="size-11" onClick={toggleTheme} aria-label="Переключить тему">{isDark ? <Sun size={18} /> : <Moon size={18} />}</Button>
        <Button size="icon" variant="ghost" className="size-11" asChild><Link to="/logout" aria-label="Выйти"><LogOut size={18} /></Link></Button>
      </header>
      {target.invalid ? <Card className="p-4" role="alert">Ссылка на заявку некорректна.</Card> :
        target.request ? <ShopChangeRequestDetailPage key={target.request + ':' + revision} mini={{ id: target.request, back, reload: () => setRevision(n => n + 1) }} /> : <Queue />}
    </main>
  );
}
