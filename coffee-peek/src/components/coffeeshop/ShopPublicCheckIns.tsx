import type { CheckInDto } from '../../api/coffeeshop';
import { usePublicCheckIns } from '../../hooks/queries/useCheckIns';
import { useLoadMoreOnScroll } from '../../hooks/useLoadMoreOnScroll';
import { useTheme } from '../../contexts/ThemeContext';
import { getThemeClasses } from '../../utils/theme';
import AppInstallButton from '../mobile-app/AppInstallButton';
import { CheckInsSection } from './CheckInsSection';

interface ShopPublicCheckInsProps {
  shopSlug: string;
  coffeeShopName: string;
  averageRating: number;
  totalCount: number;
  initialCheckIns?: CheckInDto[];
}

/** Guest-safe cursor feed: embedded shop cards are only a preview, not the full list. */
export function ShopPublicCheckIns({ shopSlug, coffeeShopName, averageRating, totalCount, initialCheckIns = [] }: ShopPublicCheckInsProps) {
  const { theme } = useTheme();
  const classes = getThemeClasses(theme);
  const query = usePublicCheckIns({ coffeeShopSlug: shopSlug, pageSize: 10 }, !!shopSlug);
  const rows = query.data?.pages.flatMap(page => page.items) ?? initialCheckIns;
  const checkIns = [...new Map(rows.map(item => [item.id, item])).values()]
    .filter(item => item.visibility === 'Public' && item.moderationState === 'Approved');
  const loadMore = () => { void query.fetchNextPage({ cancelRefetch: false }); };
  const loadMoreRef = useLoadMoreOnScroll(!!query.hasNextPage && !query.isFetching && !query.isError, loadMore);
  const retry = () => {
    if (query.isFetchNextPageError) loadMore();
    else void query.refetch();
  };
  const buttonClass = `min-h-12 w-full rounded-2xl border px-5 py-3 text-sm font-semibold transition-colors hover:border-[#EAB308] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EAB308] disabled:opacity-60 ${classes.bg.card} ${classes.border.default} ${classes.text.primary}`;

  return <CheckInsSection checkIns={checkIns} isLoading={query.isPending && !checkIns.length}
    coffeeShopName={coffeeShopName} averageRating={averageRating} totalCount={totalCount}
    showEmptyState={query.isSuccess && !query.hasNextPage}
    emptyAction={<AppInstallButton placement="shop_check_ins" className="shop-app-button mt-4!">Оставить чекин в приложении</AppInstallButton>}>
    {query.isError && <div role="alert" className={`mt-4 rounded-[20px] border p-4 ${classes.bg.card} ${classes.border.default}`}>
      <p className={`mb-3 text-sm ${classes.text.secondary}`}>
        {query.isFetchNextPageError ? 'Не удалось загрузить следующие чекины. Уже загруженные остались на странице.' : 'Не удалось загрузить публичные чекины.'}
      </p>
      <button type="button" className={buttonClass} disabled={query.isFetching} onClick={retry}>
        {query.isFetching ? 'Загружаем…' : 'Повторить загрузку'}
      </button>
    </div>}
    <div ref={loadMoreRef} className="mt-4 min-h-px">
      {query.isFetchingNextPage || query.isFetching && checkIns.length > 0
        ? <p role="status" className={`py-3 text-center text-sm ${classes.text.secondary}`}>Загрузка чекинов…</p>
        : query.hasNextPage && !query.isError && <button type="button" className={buttonClass} disabled={query.isFetching} onClick={loadMore}>Загрузить ещё</button>}
    </div>
    {query.isSuccess && checkIns.length > 0 && !query.hasNextPage && <p className={`py-3 text-center text-xs ${classes.text.secondary}`}>Все публичные чекины загружены</p>}
  </CheckInsSection>;
}
