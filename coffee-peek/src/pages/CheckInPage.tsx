import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from '@phosphor-icons/react';
import { useCheckIn } from '../hooks/queries/useCheckIns';
import { useAttributionReady } from '../hooks/useAttributionReady';
import { usePageTitle } from '../hooks/usePageTitle';
import { useTheme } from '../contexts/ThemeContext';
import { getThemeClasses } from '../utils/theme';
import CheckInCard from '../components/CheckInCard';
import WobbleRing from '../components/WobbleRing';
import Gear from '../components/Gear';

/** Shared check-in link target: one post, readable by guests when it is public and approved. */
export default function CheckInPage() {
  const { checkInId } = useParams<{ checkInId: string }>();
  const query = useCheckIn(checkInId);
  const { theme } = useTheme();
  const classes = getThemeClasses(theme);
  const status = (query.error as { status?: number } | null)?.status;
  const unavailable = status === 404 || (!!query.data && (query.data.visibility !== 'Public' || query.data.moderationState !== 'Approved'));
  const failed = query.isError || unavailable;
  const item = unavailable ? undefined : query.data;
  useAttributionReady(query.isSuccess && !!item);
  const title = !item ? 'Публикация' : item.kind === 'Home'
    ? `Кофе дома — ${item.username || 'Пользователь'}` : `${item.username || 'Пользователь'} — чекин в кофейне «${item.shopName || 'Без названия'}»`;
  const description = item
    ? (item.text?.trim() || `${[
      title,
      item.home?.beanName && `Зерно: ${item.home.beanName}`,
      (item.drinkNameRu || item.customDrinkName) && `Напиток: ${item.drinkNameRu || item.customDrinkName}`,
    ].filter(Boolean).join('. ')}.`)
    : undefined;
  usePageTitle(title, { description, canonicalPath: checkInId ? `/check-ins/${encodeURIComponent(checkInId)}` : undefined, noindex: true });

  return <main className={`min-h-screen px-4 pb-32 pt-3 sm:py-8 ${classes.bg.primary} ${classes.text.primary}`}><div className="mx-auto max-w-3xl space-y-6">
    <Link to="/" aria-label="На главную" title="На главную" className={`flex h-11 w-11 items-center justify-center rounded-full ${classes.text.secondary} hover:bg-black/5 dark:hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EAB308]`}><ArrowLeft size={24} /></Link>
    {query.isLoading && <div className="flex justify-center py-10"><WobbleRing /></div>}
    {failed && <div className="flex flex-col items-center py-8 text-center">
      <Gear name="cup" className="h-32 w-auto" />
      <p role="alert" className="site-heading mt-4">{unavailable ? 'Публикация недоступна.' : 'Публикация временно недоступна.'}</p>
      {unavailable && <p className={`mt-2 ${classes.text.secondary}`}>Возможно, автор скрыл или удалил её, или она ещё на модерации.</p>}
      {!unavailable && <button type="button" className="mt-4 min-h-11 underline" onClick={() => void query.refetch()}>Повторить</button>}
    </div>}
    {item && <CheckInCard item={item} />}
  </div></main>;
}
