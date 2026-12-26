import type { ReactNode } from 'react';
import type { CheckInDto } from '../../api/coffeeshop';
import { CheckInCardSkeleton } from '../skeletons';
import { StarIcon } from '../icons';
import Gear from '../Gear';
import Mascot from '../Mascot';
import CheckInCard from '../CheckInCard';

interface CheckInsSectionProps {
  checkIns: CheckInDto[];
  isLoading: boolean;
  coffeeShopName: string;
  averageRating: number;
  totalCount: number;
  showEmptyState?: boolean;
  emptyAction?: ReactNode;
  children?: ReactNode;
}

const ratingCategories = [
  ['Кофе', 'coffee', 'cup'],
  ['Сервис', 'service', 'dessert'],
  ['Аура', 'place', 'happy'],
] as const;

export function CheckInsSection({ checkIns, isLoading, coffeeShopName, averageRating, totalCount, showEmptyState = true, emptyAction, children }: CheckInsSectionProps) {
  const publicCheckIns = checkIns.filter(item => item.visibility === 'Public' && item.moderationState === 'Approved');
  // This is a sample from the loaded cards, not the shop's complete rating aggregate.
  const latestByAuthor = new Map<string, CheckInDto>();
  [...publicCheckIns].sort((a, b) => b.createdAtUtc.localeCompare(a.createdAtUtc)).forEach(item => {
    const author = item.author?.slug ?? item.id;
    if (!latestByAuthor.has(author)) latestByAuthor.set(author, item);
  });
  const latestRatings = [...latestByAuthor.values()].flatMap(item => item.rating &&
    ratingCategories.every(([, key]) => Number.isFinite(item.rating![key]) && item.rating![key] >= 0 && item.rating![key] <= 5)
    ? [item.rating] : []);
  const overall = Number.isFinite(averageRating) && averageRating > 0 ? averageRating.toFixed(1) : '—';

  return <section id="shop-check-ins" aria-label="Публичные чекины" className="min-w-0 scroll-mt-24">
    <h2 className={`site-heading mb-4 text-text`}>Чекины.</h2>
    {!isLoading && totalCount > 0 && <div className={`mb-5 space-y-4 rounded-card border p-4 sm:p-5 bg-surface border-border`}>
      <div className={`flex items-center gap-2 text-title3 text-text`}>
        <StarIcon filled size={24} className={'text-accent'} />
        <span>{overall} · Чекины: {totalCount}</span>
      </div>
      {latestRatings.length > 0 && <div className="space-y-3">
        {ratingCategories.map(([label, key, pose]) => {
          const value = latestRatings.reduce((sum, rating) => sum + rating[key], 0) / latestRatings.length;
          return <div key={key} className="flex items-center gap-3 sm:gap-4">
            <div className="flex w-28 shrink-0 items-center gap-2 sm:w-32"><Mascot pose={pose} size={28} /><span className={`text-callout text-text`}>{label}</span></div>
            <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={5} aria-valuenow={value} className={`h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-border`}>
              <div className={`h-full rounded-full bg-accent`} style={{ width: `${value * 20}%` }} />
            </div>
            <span className={`w-8 shrink-0 text-right text-callout font-semibold tabular-nums text-text`}>{value.toFixed(1)}</span>
          </div>;
        })}
        <p className={`text-caption leading-relaxed text-text-secondary`}>Оценки категорий — по последним посещениям авторов среди показанных чекинов</p>
      </div>}
    </div>}
    {isLoading ? <CheckInCardSkeleton count={2} /> : publicCheckIns.length ? <div className="grid items-start gap-4 sm:grid-cols-2">
      {publicCheckIns.map(item => <CheckInCard key={item.id} item={item} showShop={false} />)}
    </div> : showEmptyState ? <div className={`flex flex-col items-center rounded-card border px-5 py-8 text-center bg-surface border-border`}>
      <Gear name="cappuccino" className="h-[104px] w-auto" />
      {totalCount === 0 ? <>
        <h3 className={`site-heading mt-3 text-text`}>Оставь здесь первый чекин.</h3>
        <p className={`mt-2 max-w-md text-callout leading-relaxed text-text-secondary`}>Расскажи, какой кофе в кофейне «{coffeeShopName}» и понравилось ли тебе место. Это поможет тем, кто выбирает, куда зайти.</p>
      </> : <p className={`mt-3 text-callout text-text-secondary`}>Публичных чекинов о посещении {coffeeShopName} пока нет.</p>}
      {emptyAction}
    </div> : null}
    {children}
  </section>;
}
