import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCafeCoffeeShelf } from '../../api/cafeCoffeeShelf';
import { useFeatureExposure } from '../../hooks/useFeatureExposure';

export function CafeCoffeeShelfSection({ canonicalSlug }: { canonicalSlug: string }) {
  const headingId = useId();
  const shelf = useQuery({
    queryKey: ['cafe-coffee-shelf', canonicalSlug],
    queryFn: ({ signal }) => getCafeCoffeeShelf(canonicalSlug, signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const items = shelf.isSuccess ? shelf.data.items : [];
  const exposureRef = useFeatureExposure<HTMLElement>('shop_coffee_shelf', 'shop_detail', items.length > 0);
  // This is an optional storefront section. Never claim availability if stock cannot be read.
  if (!items.length) return null;
  return (
    <section ref={exposureRef} aria-labelledby={headingId} className="min-w-0">
      <h2 id={headingId} className="shop-section-heading">Зерно на полке.</h2>
      <div className="shop-detail-card min-w-0 p-4 sm:p-5">
        <p className="text-sm" style={{ color: 'var(--shop-muted)' }}>Пачки в наличии в этой кофейне</p>
        <ul className="mt-2 divide-y divide-[var(--shop-border)]" role="list">
          {items.map(({ coffeeSlug, coffeeName, roasterName, weightGrams }) => (
            <li key={`${coffeeSlug}:${weightGrams}`} className="flex min-h-11 items-center gap-3 py-2">
              <span className="min-w-0 flex-1 break-words">
                <span className="block font-semibold">{coffeeName}</span>
                <span className="block text-sm" style={{ color: 'var(--shop-muted)' }}>{roasterName}</span>
              </span>
              <span className="shrink-0 text-sm tabular-nums">{weightGrams} г</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
