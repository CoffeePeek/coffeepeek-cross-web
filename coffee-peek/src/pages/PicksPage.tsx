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
import Mascot from '../components/Mascot';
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
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: brand.primary }}>
                Редакция CoffeePeek
              </p>
              <h1 className="font-extended text-3xl font-black tracking-tight sm:text-5xl">
                Подборки кофеен
              </h1>
              <p className="text-base leading-relaxed" style={{ color: c.textSecondary }}>
                Проверенные кофейные маршруты, тематические коллекции и авторские рекомендации в Минске и других городах.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/search" className="discovery-pill-btn">
                Поиск кофеен
              </Link>
              <Link to="/map" className="discovery-pill-btn">
                На карте
              </Link>
            </div>
          </div>

          <nav aria-label="Фильтр подборок по городу" className="discovery-pill-row">
            <button
              type="button"
              onClick={() => selectCity('')}
              aria-pressed={!selectedCity}
              className={`discovery-pill-btn ${!selectedCity ? 'discovery-pill-btn--active' : ''}`}
            >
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
          <div
            role="alert"
            className="flex flex-col items-center justify-center rounded-[28px] border px-6 py-12 text-center"
            style={{ background: c.surface, borderColor: c.border }}
          >
            <Mascot pose="astonishment" size={128} />
            <h2 className="mt-4 text-xl font-bold">Не удалось загрузить подборки</h2>
            <p className="mt-2 max-w-md text-sm" style={{ color: c.textSecondary }}>
              Проверьте соединение и попробуйте обновить список.
            </p>
            <button
              type="button"
              onClick={() => void picksQuery.refetch()}
              className="discovery-pill-btn discovery-pill-btn--active mt-5"
            >
              Повторить
            </button>
          </div>
        ) : items.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center rounded-[28px] border px-6 py-12 text-center"
            style={{ background: c.surface, borderColor: c.border }}
          >
            <Mascot pose="search" size={128} />
            <h2 className="mt-4 text-xl font-bold">Для выбранного города пока нет подборок</h2>
            <p className="mt-2 max-w-md text-sm" style={{ color: c.textSecondary }}>
              Попробуйте посмотреть все города или откройте общий поиск кофеен.
            </p>
            {selectedCity && (
              <button
                type="button"
                onClick={() => selectCity('')}
                className="discovery-pill-btn discovery-pill-btn--active mt-5"
              >
                Показать все подборки
              </button>
            )}
          </div>
        ) : (
          <section aria-label="Список подборок" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
              <h2 id="picks-app-cta" className="font-extended text-2xl font-extrabold tracking-tight sm:text-3xl">
                Сохраняйте любимые места в приложении
              </h2>
              <p className="text-sm leading-relaxed sm:text-base" style={{ color: dark.textSecondary }}>
                Отмечайте кофейни из подборок, оставляйте чекины и следите за новыми маршрутами в CoffeePeek.
              </p>
              <Link
                to="/download"
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline"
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
