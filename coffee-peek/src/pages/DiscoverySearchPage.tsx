import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getBrewMethods, getCities, getShopTags } from '../api/coffeeshop';
import { getRoasterCards, getRoasterTags, searchShops, type Page, type RoasterCard, type ShopCard } from '../api/discovery';
import { RoasterDiscoveryCard, ShopDiscoveryCard } from '../components/discovery';
import '../components/discovery/Discovery.css';
import Mascot from '../components/Mascot';
import { ShopCardSkeleton } from '../components/skeletons';
import { useTheme } from '../contexts/ThemeContext';
import { brand, getThemeColors, shadow } from '../design-system';
import { useLoadMoreOnScroll } from '../hooks/useLoadMoreOnScroll';
import { usePageTitle } from '../hooks/usePageTitle';
import { captureAnalyticsEvent } from '../lib/analytics';
import { coffeeWaveFilterEvent } from '../utils/discoveryAnalytics';
import { consumeSsrPageData } from '../lib/ssrHydration';
import { filterRoasters, normalizeQuery, shopFiltersSchema, type ShopFilters } from '../utils/catalogSearch';
import { COFFEE_WAVES, getCoffeeWaveLabel, getCoffeeWaveRoman } from '../utils/coffeeWave';
import cityCatalog from '../seo/cityCatalog.json';
import shopCatalog from '../seo/shopCatalog.json';
import minsk from '../constants/minskCatalog.json';
import { MagnifyingGlass, SlidersHorizontal, Storefront, X } from '../components/Icon';

type TabKind = 'shops' | 'roasters';
type RoasterSort = 'name_asc' | 'assortment_desc';

const SHOP_TYPES: Array<{ value: NonNullable<ShopFilters['type']>; label: string }> = [
  { value: 'specialty', label: 'Спешелти' },
  { value: 'coffee-bar', label: 'Кофе-бар' },
  { value: 'cafe', label: 'Кафе' },
];

const PRICE_OPTIONS: Array<{ value: NonNullable<ShopFilters['priceRange']>; label: string }> = [
  { value: 'cheap', label: '< 8 BYN' },
  { value: 'moderate', label: '8 BYN' },
  { value: 'expensive', label: '> 8 BYN' },
];

const PAGE_SIZE = shopCatalog.pageSize;

function parseFiltersParam(params: URLSearchParams): ShopFilters {
  const raw = params.get('filters');
  if (raw) {
    try {
      const parsed = shopFiltersSchema.safeParse(JSON.parse(raw));
      if (parsed.success) return parsed.data;
    } catch {
      // Ignore malformed filter JSON in URL
    }
  }
  const waveRaw = Number(params.get('wave'));
  const city = params.get('citySlug') || params.get('city') || undefined;
  const tags = params.getAll('tags').filter(Boolean);
  const brewMethods = params.getAll('brewMethods').filter(Boolean);
  const priceRange = params.get('priceRange') as ShopFilters['priceRange'] | null;
  const type = params.get('type') as ShopFilters['type'] | null;
  const isOpen = params.get('isOpen') === 'true' ? true : undefined;
  const candidate = {
    ...(city ? { city } : {}),
    ...(COFFEE_WAVES.includes(waveRaw as 1 | 2 | 3 | 4) ? { coffeeWave: waveRaw } : {}),
    ...(tags.length ? { tags } : {}),
    ...(brewMethods.length ? { brewMethods } : {}),
    ...(priceRange ? { priceRange } : {}),
    ...(type ? { type } : {}),
    ...(isOpen ? { isOpen: true } : {}),
  };
  const parsed = shopFiltersSchema.safeParse(candidate);
  return parsed.success ? parsed.data : {};
}

function writeShopSearchParams(q: string, filters: ShopFilters): URLSearchParams {
  const next = new URLSearchParams();
  const normalizedQ = normalizeQuery(q);
  if (normalizedQ) next.set('q', normalizedQ);
  if (filters.city) next.set('city', filters.city);
  if (filters.coffeeWave) next.set('wave', String(filters.coffeeWave));
  if (filters.isOpen) next.set('isOpen', 'true');
  if (filters.priceRange) next.set('priceRange', filters.priceRange);
  if (filters.type) next.set('type', filters.type);
  filters.tags?.forEach(tag => next.append('tags', tag));
  filters.brewMethods?.forEach(method => next.append('brewMethods', method));
  return next;
}

function countActiveShopFilters(filters: ShopFilters): number {
  return (
    (filters.city ? 1 : 0) +
    (filters.coffeeWave ? 1 : 0) +
    (filters.isOpen ? 1 : 0) +
    (filters.priceRange ? 1 : 0) +
    (filters.type ? 1 : 0) +
    (filters.tags?.length ?? 0) +
    (filters.brewMethods?.length ?? 0)
  );
}

export default function DiscoverySearchPage({ initialTab = 'shops' }: { initialTab?: TabKind }) {
  const { theme } = useTheme();
  const c = getThemeColors(theme);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: TabKind = pathname === '/roasters' ? 'roasters' : initialTab;

  const [, segment] = pathname.match(/\/page\/([^/]+)$/) ?? [];
  const pageNumber = Number(segment ?? 1);
  const basePath = segment ? pathname.slice(0, pathname.lastIndexOf('/page/')) : pathname;
  const cityTopic = Object.values(minsk.collections).find(topic => topic.path === basePath);
  const selectedCity = cityCatalog.find(city => basePath === `/cities/${city.slug}`
    || (city.slug === 'minsk' && Boolean(cityTopic)));
  const isCatalog = basePath === '/shops' || Boolean(selectedCity);
  const usePagination = isCatalog && !shopCatalog.filterKeys.some(key => searchParams.has(key));
  const paginationPath = (page: number) => page === 1 ? basePath : `${basePath}/page/${page}`;
  const validPage = (!segment || /^[1-9]\d*$/.test(segment)) && Number.isSafeInteger(pageNumber) && pageNumber >= 1 && pageNumber <= shopCatalog.maxPage;

  const [ssrShops] = useState(() => consumeSsrPageData<Page<ShopCard>>('shops-list', pathname));
  const [ssrRoasters] = useState(() => consumeSsrPageData<RoasterCard[]>('roasters-list', 'all'));

  const q = normalizeQuery(searchParams.get('q') ?? '');
  const shopFilters = useMemo((): ShopFilters => ({
    ...parseFiltersParam(searchParams),
    ...(selectedCity ? { city: selectedCity.slug } : {}),
    ...(cityTopic && 'type' in cityTopic.filters ? { type: 'specialty' } : {}),
    ...(cityTopic && 'tags' in cityTopic.filters ? { tags: cityTopic.filters.tags } : {}),
  }), [searchParams, selectedCity, cityTopic]);
  const roasterTagsSelected = useMemo(() => searchParams.getAll('tags').filter(Boolean), [searchParams]);
  const roasterSort: RoasterSort = searchParams.get('sort') === 'assortment_desc' ? 'assortment_desc' : 'name_asc';

  const [input, setInput] = useState(q);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<ShopFilters>(shopFilters);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogTitleId = useId();

  useEffect(() => {
    setInput(q);
  }, [q]);

  useEffect(() => {
    if (sheetOpen) setDraftFilters(shopFilters);
  }, [sheetOpen, shopFilters]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (sheetOpen) {
      if (!dialog.open && typeof dialog.showModal === 'function') dialog.showModal();
      const overflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        if (dialog.open && typeof dialog.close === 'function') dialog.close();
        document.body.style.overflow = overflow;
      };
    }
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
  }, [sheetOpen]);

  const heading = cityTopic?.heading || (selectedCity ? `Кофейни ${selectedCity.genitive}` : shopCatalog.heading);
  const cityDescription = selectedCity ? `Кофейни ${selectedCity.genitive}: адреса, фото, меню и отзывы. ${selectedCity.guide}` : undefined;
  const catalogTitle = cityTopic?.title || (selectedCity ? `${heading} — адреса, меню и отзывы` : shopCatalog.title);
  const title = activeTab === 'roasters'
    ? 'Обжарщики кофе — ассортимент, кофейни и контакты | CoffeePeek'
    : isCatalog
      ? `${catalogTitle}${pageNumber > 1 ? ` — страница ${pageNumber}` : ''} | CoffeePeek`
      : 'Поиск кофеен и обжарщиков Минска и Беларуси | CoffeePeek';
  const description = activeTab === 'roasters'
    ? 'Обжарщики спешелти кофе на CoffeePeek: кофейни, где варят их зерно, особенности обжарки и контакты.'
    : cityTopic?.description || cityDescription || shopCatalog.description;

  useEffect(() => {
    const normalized = normalizeQuery(input);
    if (normalized === q) return;
    const timer = window.setTimeout(() => {
      if (activeTab === 'shops') {
        const next = writeShopSearchParams(normalized, shopFilters);
        if (isCatalog) navigate({ pathname: '/search', search: next.toString() }, { replace: false });
        else setSearchParams(next, { replace: true });
      } else {
        const next = new URLSearchParams();
        if (normalized) next.set('q', normalized);
        roasterTagsSelected.forEach(tag => next.append('tags', tag));
        if (roasterSort !== 'name_asc') next.set('sort', roasterSort);
        setSearchParams(next, { replace: true });
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [input, q, activeTab, shopFilters, roasterTagsSelected, roasterSort, setSearchParams, isCatalog, navigate]);

  const activeFiltersCount = countActiveShopFilters(shopFilters);
  const isDefaultShopsView = activeTab === 'shops' && !shopCatalog.filterKeys.some(key => searchParams.has(key));

  const citiesQuery = useQuery({
    queryKey: ['catalogs', 'cities'],
    queryFn: async () => (await getCities()).data ?? [],
    staleTime: 10 * 60_000,
    retry: false,
  });

  const tagsQuery = useQuery({
    queryKey: ['catalogs', 'shop-tags'],
    queryFn: async () => (await getShopTags()).data ?? [],
    enabled: activeTab === 'shops',
    staleTime: 10 * 60_000,
    retry: false,
  });

  const brewMethodsQuery = useQuery({
    queryKey: ['catalogs', 'brew-methods'],
    queryFn: async () => (await getBrewMethods()).data ?? [],
    enabled: activeTab === 'shops',
    staleTime: 10 * 60_000,
    retry: false,
  });

  const shopsQuery = useInfiniteQuery({
    queryKey: ['discovery', 'shops', { q, shopFilters, pageNumber, usePagination }],
    initialPageParam: pageNumber,
    queryFn: ({ pageParam, signal }) =>
      searchShops(
        {
          ...(q ? { q } : {}),
          filters: shopFilters,
          sort: q ? 'relevance' : 'recommended',
          page: pageParam,
          pageSize: PAGE_SIZE,
        },
        signal,
      ),
    getNextPageParam: lastPage =>
      !usePagination && lastPage.currentPage < lastPage.totalPages ? lastPage.currentPage + 1 : undefined,
    initialData: isDefaultShopsView && ssrShops
      ? { pages: [ssrShops], pageParams: [pageNumber] }
      : undefined,
    enabled: activeTab === 'shops' && validPage,
    staleTime: 60_000,
    retry: false,
  });

  const totalPages = Math.min(shopsQuery.data?.pages[0]?.totalPages ?? 0, shopCatalog.maxPage);
  const invalidCatalogPage = isCatalog && (!validPage || Boolean(shopsQuery.data && (
    (pageNumber > 1 && (pageNumber > totalPages || !shopsQuery.data.pages[0]?.items.length))
      || (selectedCity && !shopsQuery.data.pages[0]?.items.length)
  )));
  usePageTitle(title, {
    description,
    canonicalPath: activeTab === 'roasters' ? '/roasters' : isCatalog ? pathname : '/search',
    noindex: invalidCatalogPage || (activeTab === 'shops' && shopsQuery.isError),
  });

  const loadMoreRef = useLoadMoreOnScroll(
    activeTab === 'shops'
      && Boolean(shopsQuery.hasNextPage)
      && !shopsQuery.isFetchingNextPage
      && !shopsQuery.isFetchNextPageError,
    () => {
      void shopsQuery.fetchNextPage();
    },
  );

  const roastersQuery = useQuery({
    queryKey: ['discovery', 'roasters'],
    queryFn: ({ signal }) => getRoasterCards(signal),
    initialData: activeTab === 'roasters' ? ssrRoasters : undefined,
    enabled: activeTab === 'roasters',
    staleTime: 5 * 60_000,
    retry: false,
  });

  const roasterTagsQuery = useQuery({
    queryKey: ['catalogs', 'roaster-tags'],
    queryFn: ({ signal }) => getRoasterTags(signal),
    enabled: activeTab === 'roasters',
    staleTime: 10 * 60_000,
    retry: false,
  });

  const filteredRoasters = useMemo(() => {
    const items = filterRoasters(
      Array.isArray(roastersQuery.data) ? roastersQuery.data : [],
      { q, filters: { tags: roasterTagsSelected }, sort: roasterSort },
    );
    if (roasterSort === 'assortment_desc') {
      return [...items].sort((left, right) =>
        Number(right.availableCoffeeProducts ?? right.coffeeProductsCount ?? 0)
          - Number(left.availableCoffeeProducts ?? left.coffeeProductsCount ?? 0)
        || Number(right.coffeeShopsCount ?? 0) - Number(left.coffeeShopsCount ?? 0)
        || (left.name ?? '').localeCompare(right.name ?? '', 'ru'));
    }
    return [...items].sort((left, right) => (left.name ?? '').localeCompare(right.name ?? '', 'ru'));
  }, [roastersQuery.data, q, roasterTagsSelected, roasterSort]);

  const updateShops = (nextQ: string, nextFilters: ShopFilters) => {
    const next = writeShopSearchParams(nextQ, nextFilters);
    const event = coffeeWaveFilterEvent(shopFilters, nextFilters);
    if (event) captureAnalyticsEvent('filters_applied', event);
    if (isCatalog) navigate({ pathname: '/search', search: next.toString() });
    else setSearchParams(next, { replace: false });
  };

  const toggleQuickTag = (slug: string) => {
    const current = shopFilters.tags ?? [];
    const nextTags = current.includes(slug) ? current.filter(item => item !== slug) : [...current, slug];
    updateShops(q, { ...shopFilters, tags: nextTags.length ? nextTags : undefined });
  };

  const toggleDraftArray = (field: 'tags' | 'brewMethods', value: string) => {
    setDraftFilters(prev => {
      const current = prev[field] ?? [];
      const next = current.includes(value) ? current.filter(item => item !== value) : [...current, value];
      return { ...prev, [field]: next.length ? next : undefined };
    });
  };

  const toggleRoasterTag = (slug: string) => {
    const nextTags = roasterTagsSelected.includes(slug)
      ? roasterTagsSelected.filter(item => item !== slug)
      : [...roasterTagsSelected, slug];
    const next = new URLSearchParams();
    if (q) next.set('q', q);
    nextTags.forEach(tag => next.append('tags', tag));
    if (roasterSort !== 'name_asc') next.set('sort', roasterSort);
    setSearchParams(next, { replace: false });
  };

  const switchTab = (tab: TabKind) => {
    if (tab === activeTab) return;
    const nextParams = q ? `?${new URLSearchParams({ q })}` : '';
    navigate(tab === 'roasters' ? `/roasters${nextParams}` : `/search${nextParams}`);
  };

  const cities = (citiesQuery.data ?? []).filter(city => city.id && city.name);
  const shopTags = tagsQuery.data ?? [];
  const brewMethods = brewMethodsQuery.data ?? [];
  const laptopTag = shopTags.find(tag => tag.slug === 'laptop-friendly');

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

  const shopItems = useMemo(() => {
    const pages = shopsQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const list: ShopCard[] = [];
    for (const pageData of pages) {
      for (const item of pageData.items ?? []) {
        const key = item.address?.slug || item.address?.canonicalPath || item.name;
        if (key && seen.has(key)) continue;
        if (key) seen.add(key);
        list.push(item);
      }
    }
    return list;
  }, [shopsQuery.data]);
  const totalShops = shopsQuery.data?.pages?.[0]?.totalItems ?? shopItems.length;

  return (
    <div className="discovery-page" style={themeVars}>
      <main id="main-content" className="discovery-shell space-y-6">
        <header className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-extended text-3xl font-black tracking-tight sm:text-4xl">
                {activeTab === 'roasters' ? 'Обжарщики кофе' : isCatalog ? heading : 'Поиск кофеен'}
              </h1>
              <p className="mt-1 text-sm sm:text-base" style={{ color: c.textSecondary }}>
                {activeTab === 'roasters'
                  ? 'Обжарщики спешелти кофе и заведения, где заваривают их зерно.'
                  : cityTopic?.guide || cityDescription || 'Находите кофейни по городу, волне, цене и способам заваривания.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div role="tablist" aria-label="Каталог" className="discovery-segmented">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'shops'}
                  onClick={() => switchTab('shops')}
                  className={`discovery-segmented-tab ${activeTab === 'shops' ? 'discovery-segmented-tab--active' : ''}`}
                >
                  Кофейни
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'roasters'}
                  onClick={() => switchTab('roasters')}
                  className={`discovery-segmented-tab ${activeTab === 'roasters' ? 'discovery-segmented-tab--active' : ''}`}
                >
                  <Storefront size={16} aria-hidden />
                  Обжарщики
                </button>
              </div>
            </div>
          </div>

          <div className="relative">
            <MagnifyingGlass
              size={20}
              color={c.textSecondary}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2"
              aria-hidden
            />
            <input
              type="search"
              value={input}
              onChange={event => setInput(event.target.value)}
              placeholder={activeTab === 'roasters' ? 'Найти обжарщика по названию…' : 'Кофейня, адрес или зерно…'}
              aria-label={activeTab === 'roasters' ? 'Поиск обжарщиков' : 'Поиск кофеен'}
              maxLength={100}
              className="h-12 w-full rounded-full border pl-12 pr-12 text-base transition-colors focus:border-[#EAB308] focus:outline-none focus:ring-2 focus:ring-[#EAB308]/20"
              style={{ background: c.surface, borderColor: c.border, color: c.textPrimary }}
            />
            {input && (
              <button
                type="button"
                aria-label="Очистить поиск"
                onClick={() => {
                  setInput('');
                  if (activeTab === 'shops') updateShops('', shopFilters);
                  else {
                    const next = new URLSearchParams();
                    roasterTagsSelected.forEach(tag => next.append('tags', tag));
                    if (roasterSort !== 'name_asc') next.set('sort', roasterSort);
                    setSearchParams(next, { replace: false });
                  }
                }}
                className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EAB308]"
                style={{ color: c.textSecondary }}
              >
                <X size={18} aria-hidden />
              </button>
            )}
          </div>

          {activeTab === 'shops' ? (
            <div className="space-y-3">
              <div className="discovery-pill-wrap" role="group" aria-label="Быстрые фильтры кофеен">
                <button
                  type="button"
                  onClick={() => setSheetOpen(true)}
                  className={`discovery-pill-btn ${activeFiltersCount > 0 ? 'discovery-pill-btn--active' : ''}`}
                >
                  <SlidersHorizontal size={17} aria-hidden />
                  <span>Фильтры{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}</span>
                </button>

                <label className="sr-only" htmlFor="quick-city-select">Город</label>
                <select
                  id="quick-city-select"
                  value={shopFilters.city ?? ''}
                  onChange={event => updateShops(q, { ...shopFilters, city: event.target.value || undefined })}
                  className="discovery-pill-btn discovery-pill-select"
                >
                  <option value="">Все города</option>
                  {cities.map(city => (
                    <option key={city.id} value={city.id}>{city.name}</option>
                  ))}
                </select>

                <button
                  type="button"
                  aria-pressed={Boolean(shopFilters.isOpen)}
                  onClick={() => updateShops(q, { ...shopFilters, isOpen: shopFilters.isOpen ? undefined : true })}
                  className={`discovery-pill-btn ${shopFilters.isOpen ? 'discovery-pill-btn--active' : ''}`}
                >
                  Открыто сейчас
                </button>

                <button
                  type="button"
                  aria-pressed={shopFilters.type === 'specialty'}
                  onClick={() => updateShops(q, { ...shopFilters, type: shopFilters.type === 'specialty' ? undefined : 'specialty' })}
                  className={`discovery-pill-btn ${shopFilters.type === 'specialty' ? 'discovery-pill-btn--active' : ''}`}
                >
                  Спешелти
                </button>

                <button
                  type="button"
                  aria-pressed={shopFilters.coffeeWave === 3}
                  aria-label="3-я волна"
                  title="3-я волна"
                  onClick={() => updateShops(q, { ...shopFilters, coffeeWave: shopFilters.coffeeWave === 3 ? undefined : 3 })}
                  className={`discovery-pill-btn ${shopFilters.coffeeWave === 3 ? 'discovery-pill-btn--active' : ''}`}
                >
                  III
                </button>

                {laptopTag && (
                  <button
                    type="button"
                    aria-pressed={Boolean(shopFilters.tags?.includes(laptopTag.slug))}
                    onClick={() => toggleQuickTag(laptopTag.slug)}
                    className={`discovery-pill-btn ${shopFilters.tags?.includes(laptopTag.slug) ? 'discovery-pill-btn--active' : ''}`}
                  >
                    {laptopTag.name}
                  </button>
                )}
              </div>

              {(activeFiltersCount > 0 || q) && (
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  {shopFilters.city && (
                    <button
                      type="button"
                      onClick={() => updateShops(q, { ...shopFilters, city: undefined })}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1"
                      style={{ borderColor: `${brand.primary}50`, background: `${brand.primary}18`, color: brand.primary }}
                    >
                      <span>{cities.find(city => city.id === shopFilters.city)?.name ?? shopFilters.city}</span>
                      <X size={13} aria-hidden />
                    </button>
                  )}
                  {shopFilters.coffeeWave && (
                    <button
                      type="button"
                      aria-label={getCoffeeWaveLabel(shopFilters.coffeeWave) ? `Убрать фильтр: ${getCoffeeWaveLabel(shopFilters.coffeeWave)}` : undefined}
                      title={getCoffeeWaveLabel(shopFilters.coffeeWave) ?? undefined}
                      onClick={() => updateShops(q, { ...shopFilters, coffeeWave: undefined })}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1"
                      style={{ borderColor: `${brand.primary}50`, background: `${brand.primary}18`, color: brand.primary }}
                    >
                      <span>{getCoffeeWaveRoman(shopFilters.coffeeWave)}</span>
                      <X size={13} aria-hidden />
                    </button>
                  )}
                  {shopFilters.priceRange && (
                    <button
                      type="button"
                      onClick={() => updateShops(q, { ...shopFilters, priceRange: undefined })}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1"
                      style={{ borderColor: `${brand.primary}50`, background: `${brand.primary}18`, color: brand.primary }}
                    >
                      <span>{PRICE_OPTIONS.find(item => item.value === shopFilters.priceRange)?.label}</span>
                      <X size={13} aria-hidden />
                    </button>
                  )}
                  {shopFilters.brewMethods?.map(code => (
                    <button
                      key={code}
                      type="button"
                      onClick={() =>
                        updateShops(
                          q,
                          { ...shopFilters, brewMethods: shopFilters.brewMethods?.filter(item => item !== code) },
                        )
                      }
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1"
                      style={{ borderColor: `${brand.primary}50`, background: `${brand.primary}18`, color: brand.primary }}
                    >
                      <span>{brewMethods.find(method => method.slug === code || method.id === code)?.name ?? code}</span>
                      <X size={13} aria-hidden />
                    </button>
                  ))}
                  {shopFilters.tags?.map(slug => (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => toggleQuickTag(slug)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1"
                      style={{ borderColor: `${brand.primary}50`, background: `${brand.primary}18`, color: brand.primary }}
                    >
                      <span>{shopTags.find(tag => tag.slug === slug)?.name ?? slug}</span>
                      <X size={13} aria-hidden />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setInput('');
                      updateShops('', {});
                    }}
                    className="inline-flex min-h-9 items-center px-2 underline underline-offset-4"
                    style={{ color: c.textSecondary }}
                  >
                    Сбросить всё
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="discovery-pill-wrap" role="group" aria-label="Теги обжарщиков">
                {(roasterTagsQuery.data ?? []).map(tag => {
                  const active = roasterTagsSelected.includes(tag.slug);
                  return (
                    <button
                      key={tag.slug}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleRoasterTag(tag.slug)}
                      className={`discovery-pill-btn ${active ? 'discovery-pill-btn--active' : ''}`}
                    >
                      {tag.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="roaster-sort" className="text-xs font-semibold" style={{ color: c.textSecondary }}>
                  Сортировка:
                </label>
                <select
                  id="roaster-sort"
                  value={roasterSort}
                  onChange={event => {
                    const next = new URLSearchParams();
                    if (q) next.set('q', q);
                    roasterTagsSelected.forEach(tag => next.append('tags', tag));
                    if (event.target.value !== 'name_asc') next.set('sort', event.target.value);
                    setSearchParams(next, { replace: false });
                  }}
                  className="discovery-pill-btn discovery-pill-select"
                >
                  <option value="name_asc">По названию</option>
                  <option value="assortment_desc">По ассортименту</option>
                </select>
              </div>
            </div>
          )}
          {isCatalog && (
            <nav aria-label="Кофейни по городам" className="flex flex-wrap gap-2">
              <a className="discovery-pill-btn" href="/shops">Все кофейни</a>
              {cityCatalog.map(city => <a className="discovery-pill-btn" key={city.slug} href={`/cities/${city.slug}`}>{city.name}</a>)}
              {selectedCity?.slug === 'minsk' && Object.values(minsk.collections).map(topic => (
                <a className="discovery-pill-btn" key={topic.path} href={topic.path}>{topic.heading}</a>
              ))}
            </nav>
          )}
        </header>

        {activeTab === 'shops' ? (
          invalidCatalogPage ? (
            <section className="space-y-3">
              <h2 className="text-xl font-bold">Страница каталога не найдена</h2>
              <a className="discovery-pill-btn" href={basePath}>К списку кофеен</a>
            </section>
          ) : shopsQuery.isPending ? (
            <div role="status" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <span className="sr-only">Загружаем кофейни</span>
              <ShopCardSkeleton count={6} />
            </div>
          ) : shopsQuery.isError && !shopItems.length ? (
            <div
              role="alert"
              className="flex flex-col items-center justify-center rounded-[28px] border px-6 py-12 text-center"
              style={{ background: c.surface, borderColor: c.border }}
            >
              <Mascot pose="astonishment" size={128} />
              <h2 className="mt-4 text-xl font-bold">Не удалось загрузить кофейни</h2>
              <p className="mt-2 max-w-md text-sm" style={{ color: c.textSecondary }}>
                Попробуйте обновить страницу или повторить запрос.
              </p>
              <button
                type="button"
                onClick={() => void shopsQuery.refetch()}
                className="discovery-pill-btn discovery-pill-btn--active mt-5"
              >
                Повторить
              </button>
            </div>
          ) : shopItems.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center rounded-[28px] border px-6 py-12 text-center"
              style={{ background: c.surface, borderColor: c.border }}
            >
              <Mascot pose="search" size={128} />
              <h2 className="mt-4 text-xl font-bold">Кофейни по этим фильтрам не найдены</h2>
              <p className="mt-2 max-w-md text-sm" style={{ color: c.textSecondary }}>
                Попробуйте изменить поисковый запрос или сбросить часть ограничений.
              </p>
              <button
                type="button"
                onClick={() => {
                  setInput('');
                  updateShops('', {});
                }}
                className="discovery-pill-btn discovery-pill-btn--active mt-5"
              >
                Сбросить фильтры
              </button>
            </div>
          ) : (
            <section aria-label="Результаты поиска кофеен" className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm" style={{ color: c.textSecondary }}>
                <span>Найдено кофеен: {totalShops}</span>
                {!usePagination && shopItems.length < totalShops && (
                  <span>Показано {shopItems.length} из {totalShops}</span>
                )}
              </div>

              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {shopItems.map(shop => (
                  <ShopDiscoveryCard key={shop.address.slug} shop={shop} />
                ))}
              </div>

              {shopsQuery.isFetchingNextPage && (
                <div role="status" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  <span className="sr-only">Загружаем ещё кофейни</span>
                  <ShopCardSkeleton count={3} />
                </div>
              )}

              {shopsQuery.isFetchNextPageError && (
                <div className="flex flex-col items-center gap-3 pt-2 text-center">
                  <p className="text-sm" style={{ color: c.textSecondary }}>
                    Не удалось загрузить следующие кофейни
                  </p>
                  <button
                    type="button"
                    onClick={() => void shopsQuery.fetchNextPage()}
                    className="discovery-pill-btn"
                  >
                    Повторить
                  </button>
                </div>
              )}

              {usePagination && totalPages > 1 && (
                <nav aria-label="Страницы каталога" className="flex flex-wrap items-center justify-center gap-3">
                  {pageNumber > 1 && <a className="discovery-pill-btn" href={paginationPath(pageNumber - 1)}>Назад</a>}
                  <span>Страница {pageNumber} из {totalPages}</span>
                  {pageNumber < totalPages && <a className="discovery-pill-btn" href={paginationPath(pageNumber + 1)}>Далее</a>}
                  {pageNumber > 2 && <a className="discovery-pill-btn" href={basePath}>На первую</a>}
                </nav>
              )}
              {!usePagination && <div ref={loadMoreRef} aria-hidden className="h-1" />}
            </section>
          )
        ) : roastersQuery.isPending ? (
          <div role="status" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <span className="sr-only">Загружаем обжарщиков</span>
            <ShopCardSkeleton count={6} />
          </div>
        ) : roastersQuery.isError && !(roastersQuery.data ?? []).length ? (
          <div
            role="alert"
            className="flex flex-col items-center justify-center rounded-[28px] border px-6 py-12 text-center"
            style={{ background: c.surface, borderColor: c.border }}
          >
            <Mascot pose="astonishment" size={128} />
            <h2 className="mt-4 text-xl font-bold">Не удалось загрузить обжарщиков</h2>
            <button
              type="button"
              onClick={() => void roastersQuery.refetch()}
              className="discovery-pill-btn discovery-pill-btn--active mt-5"
            >
              Повторить
            </button>
          </div>
        ) : filteredRoasters.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center rounded-[28px] border px-6 py-12 text-center"
            style={{ background: c.surface, borderColor: c.border }}
          >
            <Mascot pose="search" size={128} />
            <h2 className="mt-4 text-xl font-bold">Обжарщики не найдены</h2>
            <button
              type="button"
              onClick={() => {
                setInput('');
                setSearchParams(new URLSearchParams(), { replace: false });
              }}
              className="discovery-pill-btn discovery-pill-btn--active mt-5"
            >
              Сбросить поиск
            </button>
          </div>
        ) : (
          <section aria-label="Список обжарщиков" className="space-y-4">
            <p className="text-sm" style={{ color: c.textSecondary }}>
              Найдено обжарщиков: {filteredRoasters.length}
            </p>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredRoasters.map((roaster, index) => (
                <RoasterDiscoveryCard key={roaster.address.slug || `${roaster.name}-${index}`} roaster={roaster} />
              ))}
            </div>
          </section>
        )}
      </main>

      <dialog
        id="search-filters-dialog"
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        onCancel={event => {
          event.preventDefault();
          setSheetOpen(false);
        }}
        onClick={event => {
          if (event.target === event.currentTarget) setSheetOpen(false);
        }}
        style={{ background: c.surface, color: c.textPrimary, borderColor: c.border }}
        className="discovery-sheet-dialog"
      >
        <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: c.border }}>
          <h2 id={dialogTitleId} className="text-lg font-extrabold tracking-tight">
            Фильтры кофеен
          </h2>
          <button
            type="button"
            aria-label="Закрыть фильтры"
            onClick={() => setSheetOpen(false)}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border p-0"
            style={{ borderColor: c.border, color: c.textPrimary }}
          >
            <X size={20} aria-hidden />
          </button>
        </div>

        <div className="max-h-[60dvh] space-y-6 overflow-y-auto px-5 py-5">
          <div className="space-y-2">
            <label htmlFor="sheet-city-select" className="block text-xs font-bold uppercase tracking-wider" style={{ color: c.textSecondary }}>
              Город
            </label>
            <select
              id="sheet-city-select"
              value={draftFilters.city ?? ''}
              onChange={event => setDraftFilters(prev => ({ ...prev, city: event.target.value || undefined }))}
              className="min-h-11 w-full rounded-2xl border px-4 text-sm font-semibold"
              style={{ background: c.input, borderColor: c.border, color: c.textPrimary }}
            >
              <option value="">Все города</option>
              {cities.map(city => (
                <option key={city.id} value={city.id}>{city.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: c.textSecondary }}>Статус</p>
            <button
              type="button"
              aria-pressed={Boolean(draftFilters.isOpen)}
              onClick={() => setDraftFilters(prev => ({ ...prev, isOpen: prev.isOpen ? undefined : true }))}
              className={`discovery-pill-btn ${draftFilters.isOpen ? 'discovery-pill-btn--active' : ''}`}
            >
              Только открытые сейчас
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: c.textSecondary }}>Кофейная волна</p>
            <div className="discovery-pill-wrap">
              {COFFEE_WAVES.map(wave => {
                const active = draftFilters.coffeeWave === wave;
                const waveLabel = getCoffeeWaveLabel(wave) ?? undefined;
                return (
                  <button
                    key={wave}
                    type="button"
                    aria-pressed={active}
                    aria-label={waveLabel}
                    title={waveLabel}
                    onClick={() => setDraftFilters(prev => ({ ...prev, coffeeWave: active ? undefined : wave }))}
                    className={`discovery-pill-btn min-w-11 ${active ? 'discovery-pill-btn--active' : ''}`}
                  >
                    {getCoffeeWaveRoman(wave)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: c.textSecondary }}>Формат заведения</p>
            <div className="discovery-pill-wrap">
              {SHOP_TYPES.map(item => {
                const active = draftFilters.type === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraftFilters(prev => ({ ...prev, type: active ? undefined : item.value }))}
                    className={`discovery-pill-btn ${active ? 'discovery-pill-btn--active' : ''}`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: c.textSecondary }}>Цена капучино</p>
            <div className="discovery-pill-wrap">
              {PRICE_OPTIONS.map(item => {
                const active = draftFilters.priceRange === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraftFilters(prev => ({ ...prev, priceRange: active ? undefined : item.value }))}
                    className={`discovery-pill-btn ${active ? 'discovery-pill-btn--active' : ''}`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {brewMethods.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider" style={{ color: c.textSecondary }}>Способы заваривания</p>
              <div className="discovery-pill-wrap">
                {brewMethods.map(method => {
                  const code = method.slug || method.id;
                  const active = Boolean(draftFilters.brewMethods?.includes(code));
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleDraftArray('brewMethods', code)}
                      className={`discovery-pill-btn ${active ? 'discovery-pill-btn--active' : ''}`}
                    >
                      {method.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {shopTags.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider" style={{ color: c.textSecondary }}>Особенности</p>
              <div className="discovery-pill-wrap">
                {shopTags.map(tag => {
                  const active = Boolean(draftFilters.tags?.includes(tag.slug));
                  return (
                    <button
                      key={tag.slug}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleDraftArray('tags', tag.slug)}
                      className={`discovery-pill-btn ${active ? 'discovery-pill-btn--active' : ''}`}
                    >
                      {tag.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t px-5 py-4" style={{ borderColor: c.border }}>
          <button
            type="button"
            onClick={() => {
              setDraftFilters({});
              updateShops(q, {});
              setSheetOpen(false);
            }}
            className="discovery-pill-btn"
          >
            Сбросить
          </button>
          <button
            type="button"
            onClick={() => {
              updateShops(q, draftFilters);
              setSheetOpen(false);
            }}
            className="discovery-pill-btn discovery-pill-btn--active flex-1 sm:flex-none"
          >
            Показать кофейни
          </button>
        </div>
      </dialog>
    </div>
  );
}
