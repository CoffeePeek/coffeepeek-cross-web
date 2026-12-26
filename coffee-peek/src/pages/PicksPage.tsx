import { CityLandmarkIcon } from '../components/discovery/CityLandmarkIcon';
import { useMemo, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getCities } from '../api/coffeeshop';
import {
  getAllEditorialCollections,
  getEditorialCollections,
  type PublicEditorialSummary,
} from '../api/editorialCollections';
import { EditorialCollectionCard } from '../components/discovery';
import '../components/discovery/Discovery.css';
import EmptyState from '../components/EmptyState';
import PageHead from '../components/PageHead';
import { MobileAppDownload } from '../components/mobile-app';
import { ShopCardSkeleton } from '../components/skeletons';
import { useTheme } from '../contexts/ThemeContext';
import { brand, dark, getThemeColors, shadow } from '../design-system';
import { usePageTitle } from '../hooks/usePageTitle';
import { consumeSsrPageData } from '../lib/ssrHydration';
import { ArrowRight } from '../components/Icon';

interface PicksSsrPayload {
  items: PublicEditorialSummary[];
  cities: Array<{ address?: { slug?: string }; id?: string; name: string }>;
}

export default function PicksPage() {
  const { theme } = useTheme();
  const c = getThemeColors(theme);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedCity = (searchParams.get('city') || searchParams.get('citySlug') || '').trim().toLowerCase();
  const [ssrData] = useState(() => consumeSsrPageData<PicksSsrPayload>('picks', 'all'));

  usePageTitle('Подборки кофеен Минска и Беларуси — CoffeePeek', {
    description: 'Тематические и городские подборки кофеен от редакции CoffeePeek: спешелти, авторские маршруты, уютные места для работы и кофейные открытия.',
    canonicalPath: '/picks',
  });

  const citiesQuery = useQuery({
    queryKey: ['catalogs', 'cities'],
    queryFn: async () => (await getCities()).data ?? [],
    initialData: ssrData?.cities?.length
      ? ssrData.cities.map(city => ({
          id: city.address?.slug ?? city.id ?? '',
          name: city.name,
          canonicalPath: city.address?.slug ? `/cities/${city.address.slug}` : undefined,
        }))
      : undefined,
    staleTime: 10 * 60_000,
    retry: false,
  });

  const cityOptions = useMemo(
    () => (citiesQuery.data ?? []).filter(city => city.id && city.name),
    [citiesQuery.data],
  );

  const picksQuery = useQuery({
    queryKey: ['editorial-collections', 'public', selectedCity || 'all', cityOptions.map(city => city.id).join(',')],
    queryFn: async ({ signal }) => {
      if (selectedCity) {
        return (await getEditorialCollections({ citySlug: selectedCity }, signal)).items;
      }
      return getAllEditorialCollections(cityOptions, signal);
    },
    initialData: !selectedCity && ssrData?.items ? ssrData.items : undefined,
    enabled: Boolean(selectedCity) || cityOptions.length > 0 || !citiesQuery.isPending,
    staleTime: 2 * 60_000,
    retry: false,
  });

  const selectCity = (citySlug: string) => {
    const next = new URLSearchParams(searchParams);
    next.delete('citySlug');
    if (citySlug) next.set('city', citySlug);
    else next.delete('city');
    setSearchParams(next, { replace: false });
  };

  const themeVars = {
    background: c.background,
    color: c.textPrimary,
    '--disc-surface': c.surface,
    '--disc-border': c.border,
    '--disc-text': c.textPrimary,
    '--disc-muted': c.textSecondary,
    '--disc-accent': brand.primary,
    '--disc-inset': theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(28,25,23,0.04)',
    '--disc-shadow': shadow.card,
    '--disc-shadow-hover': shadow.cardHover,
  } as CSSProperties;

  const items = picksQuery.data ?? [];

  return (
    <div className="discovery-page" style={themeVars}>
      <main id="main-content" className="discovery-shell space-y-8">
        <header className="space-y-4">
          <PageHead gear={['chemex', 'cup']} title="Подборки кофеен" lead="Проверенные маршруты и коллекции в Минске и других городах." />

          <nav aria-label="Фильтр подборок по городу" className="discovery-pill-row">
            <button
              type="button"
              onClick={() => selectCity('')}
              aria-pressed={!selectedCity}
              className={`discovery-pill-btn ${!selectedCity ? 'discovery-pill-btn--active' : ''}`}
            >
              <CityLandmarkIcon city="" />
              Все города
            </button>
            {cityOptions.map(city => {
              const active = selectedCity === city.id;
              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => selectCity(city.id)}
                  aria-pressed={active}
                  className={`discovery-pill-btn ${active ? 'discovery-pill-btn--active' : ''}`}
                >
                  <CityLandmarkIcon city={city.id} />
                  {city.name}
                </button>
              );
            })}
          </nav>
        </header>

        {picksQuery.isPending ? (
          <div role="status" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <span className="sr-only">Загружаем подборки CoffeePeek</span>
            <ShopCardSkeleton count={3} />
          </div>
        ) : picksQuery.isError && !items.length ? (
          <EmptyState alert gear="aeropress" title="Не удалось загрузить подборки" text="Проверь соединение и обнови список.">
            <button
              type="button"
              onClick={() => void picksQuery.refetch()}
              className="discovery-pill-btn discovery-pill-btn--active"
            >
              Повторить
            </button>
          </EmptyState>
        ) : items.length === 0 ? (
          <EmptyState gear="cup" title="Для выбранного города пока нет подборок" text="Посмотри все города или открой общий поиск.">
            {selectedCity && (
              <button
                type="button"
                onClick={() => selectCity('')}
                className="discovery-pill-btn discovery-pill-btn--active"
              >
                Показать все подборки
              </button>
            )}
          </EmptyState>
        ) : (
          <section aria-label="Список подборок" className="discovery-picks-strip">
            {items.map(item => (
              <EditorialCollectionCard key={item.slug} item={item} />
            ))}
          </section>
        )}

        <section
          aria-labelledby="picks-app-cta"
          className="rounded-[28px] border px-6 py-8 sm:px-10 sm:py-10"
          style={{ background: dark.background, color: dark.textPrimary, borderColor: dark.border }}
        >
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-2">
              <h2 id="picks-app-cta" className="site-heading">
                Сохраняй любимые места в приложении.
              </h2>
              <p className="site-lead" style={{ color: dark.textSecondary }}>
                Отмечай кофейни из подборок, оставляй чекины и следи за новыми маршрутами.
              </p>
              <Link
                to="/download"
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold lowercase underline-offset-4 hover:underline"
                style={{ color: brand.primary }}
              >
                Все способы установки <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
            <MobileAppDownload variant="inline" />
          </div>
        </section>
      </main>
    </div>
  );
}
