import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getCoffeeDetails, type CoffeeDetails } from '../api/discovery';
import { Coffee } from '../components/Icon';
import WobbleRing from '../components/WobbleRing';
import { useEntityDetailAnalytics } from '../hooks/useEntityDetailAnalytics';
import { usePageTitle } from '../hooks/usePageTitle';
import { captureAnalyticsEvent } from '../lib/analytics';
import { consumeSsrPageData } from '../lib/ssrHydration';

function coffeePath(slug: string): string {
  return `/coffees/${encodeURIComponent(slug)}`;
}

export default function CoffeeDetailPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [hydrated] = useState(() => consumeSsrPageData<CoffeeDetails>('coffee', slug));
  const query = useQuery({
    queryKey: ['coffee', 'public-detail', slug],
    queryFn: ({ signal }) => getCoffeeDetails(slug, signal),
    initialData: hydrated,
    staleTime: hydrated ? 30_000 : 0,
    gcTime: 0,
    retry: false,
  });
  const coffee = query.data;
  const canonicalPath = coffeePath(coffee?.address.slug ?? slug);
  useEffect(() => {
    if (coffee && coffee.address.slug !== slug) navigate(canonicalPath, { replace: true, state });
  }, [coffee, canonicalPath, navigate, slug, state]);
  usePageTitle(coffee ? `${coffee.name} — CoffeePeek` : 'Кофе — CoffeePeek', {
    description: coffee?.description || undefined, canonicalPath, noindex: true,
  });
  useEntityDetailAnalytics('coffee', coffee?.address.slug);
  if (query.isPending) return <main id="main-content" className="grid min-h-[50dvh] place-items-center" aria-busy="true"><WobbleRing size={40} /></main>;
  if (!coffee) {
    const missing = (query.error as { status?: number } | null)?.status === 404;
    return (
      <main id="main-content" className="mx-auto max-w-xl px-4 py-10 text-center">
        <h1 className="site-heading">{missing ? 'Кофе не найден.' : 'Карточка кофе временно недоступна.'}</h1>
        {!missing && <button type="button" className="min-h-11 px-4 underline" onClick={() => void query.refetch()}>Повторить</button>}
        <Link to="/roasters" className="inline-flex min-h-11 items-center px-4 underline">Все обжарщики</Link>
      </main>
    );
  }
  const cover = coffee.photos?.[0];
  const photo = cover?.urls?.detail || cover?.fullUrl;
  const roaster = coffee.roaster;
  const countries = coffee.countries?.map(country => country.nameRu || country.nameEn).filter(Boolean).join(' · ');
  return (
    <main id="main-content" className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-20 pt-6 sm:px-8">
      {roaster?.address?.slug && <Link to={`/roasters/${encodeURIComponent(roaster.address.slug)}`}
        className="inline-flex min-h-11 items-center underline"
        state={{ analytics: { source: 'related' } }}
        onClick={() => captureAnalyticsEvent('entity_content_interacted', { entity_type: 'coffee', section: 'roaster', action: 'select' })}>
        {roaster.name}
      </Link>}
      <h1 className="break-words text-[30px] font-extrabold leading-tight tracking-[-.04em] sm:text-5xl">{coffee.name}</h1>
      {photo ? <img src={photo} alt={coffee.name} className="max-h-80 w-full rounded-2xl object-contain" />
        : <div className="grid min-h-28 place-items-center rounded-2xl border border-current/10"><Coffee size={40} aria-hidden="true" /></div>}
      {countries && <p className="text-sm">{countries}</p>}
      {coffee.description && <p className="whitespace-pre-line break-words leading-relaxed">{coffee.description}</p>}
      {!!coffee.tasteDescriptors?.length && <p className="text-sm">{coffee.tasteDescriptors.join(' · ')}</p>}
    </main>
  );
}
