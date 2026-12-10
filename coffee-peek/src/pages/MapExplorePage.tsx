import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { Map as MapLibreMap } from 'maplibre-gl';
import {
  getCities,
  getCoffeeShopBySlug,
  getMapSearch,
  getPhotoUrl,
  type DetailedCoffeeShop,
  type MapSearchData,
} from '../api/coffeeshop';
import { searchShops, type ShopCard } from '../api/discovery';
import ShopPhotoPlaceholder from '../components/ShopPhotoPlaceholder';
import { Shimmer } from '../components/skeletons';
import WobbleRing from '../components/WobbleRing';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { brand, getThemeColors } from '../design-system';
import { usePageTitle } from '../hooks/usePageTitle';
import { createMapMarkerLayer, type MapMarkerSpec } from '../map/markerTransitions';
import {
  applyOsmMapTheme,
  clearMapZones,
  coffeeMapClusterIcon,
  coffeeMapPinIcon,
  coffeeZoneLabelIcon,
  createOsmMap,
  getMapBoundsBox,
  getMapZoneBounds,
  MINSK_CENTER,
  renderMapZones,
  zoomToMapBounds,
} from '../map/osmMap';
import { DEFAULT_CITY_SLUG, getCityCenter, getCityZoom } from '../utils/cityGeography';
import { COFFEE_WAVES, getCoffeeWaveLabel, type CoffeeWave } from '../utils/coffeeWave';
import { getDeviceLocation } from '../utils/geolocation';
import { getShopMapLinks, getShopSchedule } from '../utils/shopDetail';
import {
  ArrowRight,
  Crosshair,
  MagnifyingGlass,
  MapPin,
  Minus,
  NavigationArrow,
  Plus,
  Polygon,
  Star,
  X,
} from '../components/Icon';
import './MapExplorePage.css';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

export default function MapExplorePage() {
  const { theme } = useTheme();
  const { showToast } = useToast();
  const c = getThemeColors(theme);
  const dark = theme === 'dark';
  const reducedMotion = usePrefersReducedMotion();
  const [searchParams, setSearchParams] = useSearchParams();

  usePageTitle('Карта кофеен Минска и Беларуси — CoffeePeek', {
    description: 'Интерактивная карта кофеен Минска и Беларуси на CoffeePeek: кофейные зоны, волны кофе, адреса, часы работы и отзывы посетителей.',
    canonicalPath: '/map',
  });

  const initialLat = Number(searchParams.get('lat'));
  const initialLon = Number(searchParams.get('lon'));
  const hasUrlCoords = searchParams.has('lat') && searchParams.has('lon')
    && Number.isFinite(initialLat) && Math.abs(initialLat) <= 90
    && Number.isFinite(initialLon) && Math.abs(initialLon) <= 180;
  const initialCity = searchParams.get('city') || DEFAULT_CITY_SLUG;
  const initialWaveNum = Number(searchParams.get('wave'));
  const initialWave: CoffeeWave | undefined = COFFEE_WAVES.includes(initialWaveNum as CoffeeWave)
    ? (initialWaveNum as CoffeeWave)
    : undefined;

  const [citySlug, setCitySlug] = useState(initialCity);
  const [waveFilter, setWaveFilter] = useState<CoffeeWave | undefined>(initialWave);
  const [showZones, setShowZones] = useState(true);
  const [selectedShopSlug, setSelectedShopSlug] = useState<string | null>(() => searchParams.get('shop'));
  const [mapLoading, setMapLoading] = useState(true);
  const [mapError, setMapError] = useState(false);
  const [mapData, setMapData] = useState<MapSearchData>({ shops: [], clusters: [], zones: [] });
  const [searchText, setSearchText] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerLayerRef = useRef<ReturnType<typeof createMapMarkerLayer> | null>(null);
  const requestAbortRef = useRef<AbortController | null>(null);
  const moveDebounceRef = useRef<number | null>(null);
  const lastZoomIntRef = useRef<number | null>(null);
  const prevThemeDarkRef = useRef(dark);
  const waveFilterRef = useRef(waveFilter);
  waveFilterRef.current = waveFilter;
  const showZonesRef = useRef(showZones);
  showZonesRef.current = showZones;
  const darkRef = useRef(dark);
  darkRef.current = dark;

  const citiesQuery = useQuery({
    queryKey: ['catalogs', 'cities'],
    queryFn: async () => (await getCities()).data ?? [],
    staleTime: 10 * 60_000,
    retry: false,
  });

  const searchQuery = useQuery({
    queryKey: ['map', 'quick-search', searchText.trim(), citySlug],
    queryFn: ({ signal }) =>
      searchShops(
        {
          q: searchText.trim(),
          filters: citySlug ? { city: citySlug } : {},
          sort: 'relevance',
          page: 1,
          pageSize: 6,
        },
        signal,
      ),
    enabled: searchText.trim().length >= 2,
    staleTime: 30_000,
    retry: false,
  });

  const selectedShopQuery = useQuery({
    queryKey: ['map', 'shop-preview', selectedShopSlug],
    queryFn: async ({ signal }) => (await getCoffeeShopBySlug(selectedShopSlug!, signal)).data,
    enabled: Boolean(selectedShopSlug),
    staleTime: 60_000,
    retry: false,
  });

  const loadViewport = useCallback(async (map: MapLibreMap) => {
    requestAbortRef.current?.abort();
    const controller = new AbortController();
    requestAbortRef.current = controller;
    setMapLoading(true);
    setMapError(false);
    try {
      const response = await getMapSearch(
        getMapBoundsBox(map),
        map.getZoom(),
        controller.signal,
        waveFilterRef.current,
      );
      if (controller.signal.aborted) return;
      setMapData(response.data);
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError' || controller.signal.aborted) return;
      setMapError(true);
    } finally {
      if (!controller.signal.aborted) setMapLoading(false);
    }
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const center = hasUrlCoords
      ? ([initialLon, initialLat] as [number, number])
      : getCityCenter(initialCity) ?? MINSK_CENTER;
    const zoom = hasUrlCoords ? 15 : getCityZoom(initialCity);
    lastZoomIntRef.current = Math.round(zoom);

    const map = createOsmMap(el, {
      center,
      zoom,
      dark: darkRef.current,
      zoomControl: false,
    });
    mapRef.current = map;
    markerLayerRef.current = createMapMarkerLayer(map);

    const scheduleLoad = () => {
      const currentZoomInt = Math.round(map.getZoom());
      if (lastZoomIntRef.current !== currentZoomInt) {
        lastZoomIntRef.current = currentZoomInt;
        if (moveDebounceRef.current) window.clearTimeout(moveDebounceRef.current);
        void loadViewport(map);
        return;
      }
      if (moveDebounceRef.current) window.clearTimeout(moveDebounceRef.current);
      moveDebounceRef.current = window.setTimeout(() => {
        void loadViewport(map);
      }, 300);
    };

    map.once('load', () => {
      void loadViewport(map);
    });
    map.on('moveend', scheduleLoad);

    return () => {
      if (moveDebounceRef.current) window.clearTimeout(moveDebounceRef.current);
      requestAbortRef.current?.abort();
      markerLayerRef.current?.clear();
      markerLayerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [hasUrlCoords, initialCity, initialLat, initialLon, loadViewport]);

  // Reload markers when wave filter changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    void loadViewport(map);
  }, [waveFilter, loadViewport]);

  // Update map style on theme toggle
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevThemeDarkRef.current === dark) return;
    prevThemeDarkRef.current = dark;
    applyOsmMapTheme(map, dark);
    map.once('style.load', () => {
      if (showZonesRef.current) renderMapZones(map, mapData.zones, dark);
    });
  }, [dark, mapData.zones]);

  // Sync zones layer & markers
  useEffect(() => {
    const map = mapRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer) return;

    if (showZones) renderMapZones(map, mapData.zones, dark);
    else clearMapZones(map);

    const specs: MapMarkerSpec[] = [];

    for (const cluster of mapData.clusters) {
      const clusterBounds = {
        minLat: cluster.bounds.minLatitude,
        minLon: cluster.bounds.minLongitude,
        maxLat: cluster.bounds.maxLatitude,
        maxLon: cluster.bounds.maxLongitude,
      };
      const el = coffeeMapClusterIcon(cluster.count);
      el.onclick = () => zoomToMapBounds(map, clusterBounds);
      specs.push({
        key: `cluster:${cluster.id ?? `${cluster.latitude}:${cluster.longitude}`}`,
        position: [cluster.longitude, cluster.latitude],
        element: el,
        bounds: clusterBounds,
      });
    }

    if (showZones) {
      for (const zone of mapData.zones) {
        const el = coffeeZoneLabelIcon(zone);
        const bounds = getMapZoneBounds(zone);
        el.onclick = () => zoomToMapBounds(map, bounds);
        specs.push({
          key: `zone:${zone.id}`,
          position: [zone.longitude, zone.latitude],
          element: el,
          bounds,
        });
      }
    }

    for (const shop of mapData.shops) {
      const selected = selectedShopSlug === shop.id;
      const el = coffeeMapPinIcon({ focus: shop.type, selected });
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-label', `Кофейня ${shop.title}`);
      el.style.zIndex = selected ? '10' : '2';
      const select = () => {
        setSelectedShopSlug(shop.id);
        map.easeTo({ center: [shop.longitude, shop.latitude], duration: reducedMotion ? 0 : 280 });
      };
      el.onclick = select;
      el.onkeydown = event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          select();
        }
      };
      specs.push({
        key: `shop:${shop.id}`,
        position: [shop.longitude, shop.latitude],
        element: el,
        groupKey: shop.primaryZoneId ? `zone:${shop.primaryZoneId}` : undefined,
      });
    }

    layer.update(specs, reducedMotion);
  }, [mapData, showZones, dark, selectedShopSlug, reducedMotion]);

  // Close preview on Escape
  useEffect(() => {
    if (!selectedShopSlug) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedShopSlug(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedShopSlug]);

  const selectCity = (nextSlug: string) => {
    setCitySlug(nextSlug);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('lat');
    nextParams.delete('lon');
    nextParams.delete('shop');
    if (nextSlug && nextSlug !== DEFAULT_CITY_SLUG) nextParams.set('city', nextSlug);
    else nextParams.delete('city');
    setSearchParams(nextParams, { replace: true });
    const center = getCityCenter(nextSlug) ?? MINSK_CENTER;
    mapRef.current?.easeTo({
      center,
      zoom: getCityZoom(nextSlug),
      duration: reducedMotion ? 0 : 450,
    });
  };

  const selectSearchResult = async (card: ShopCard) => {
    setSearchFocused(false);
    setSearchText(card.name);
    setSelectedShopSlug(card.address.slug);
    try {
      const response = await getCoffeeShopBySlug(card.address.slug);
      const { latitude, longitude } = response.data?.location ?? {};
      if (typeof latitude === 'number' && typeof longitude === 'number') {
        mapRef.current?.easeTo({
          center: [longitude, latitude],
          zoom: Math.max(mapRef.current.getZoom(), 15),
          duration: reducedMotion ? 0 : 450,
        });
      }
    } catch {
      // Preview card will show retry state if details fail
    }
  };

  const centerOnUser = async () => {
    const position = await getDeviceLocation();
    if (!position) {
      showToast('Не удалось получить геолокацию. Проверьте разрешение в браузере.', 'info');
      return;
    }
    mapRef.current?.easeTo({
      center: [position.coords.longitude, position.coords.latitude],
      zoom: 15,
      duration: reducedMotion ? 0 : 450,
    });
  };

  const cities = (citiesQuery.data ?? []).filter(city => city.id && city.name);
  const searchResults = searchQuery.data?.items ?? [];
  const previewShop: DetailedCoffeeShop | undefined = selectedShopQuery.data;

  const themeVars = {
    '--map-glass-bg': dark ? 'rgba(26, 20, 18, 0.84)' : 'rgba(255, 255, 255, 0.88)',
    '--map-glass-border': dark ? '#3D2F28' : '#E7E5E4',
    '--map-text': c.textPrimary,
    '--map-muted': c.textSecondary,
  } as CSSProperties;

  return (
    <main id="main-content" className="map-explore-viewport" style={themeVars}>
      <h1 className="sr-only">Интерактивная карта кофеен CoffeePeek</h1>
      <div ref={containerRef} className="map-explore-canvas" aria-label="Карта кофеен" />

      <div className="map-explore-topbar">
        <div className="map-explore-topbar-group flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="map-city-select" className="sr-only">Выбрать город на карте</label>
          <select
            id="map-city-select"
            value={citySlug}
            onChange={event => selectCity(event.target.value)}
            className="map-explore-glass min-h-11 rounded-full px-4 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EAB308]"
          >
            {cities.length > 0
              ? cities.map(city => <option key={city.id} value={city.id}>{city.name}</option>)
              : <option value="minsk">Минск</option>}
          </select>

          <div className="relative min-w-0 sm:w-72">
            <MagnifyingGlass
              size={18}
              color={c.textSecondary}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden
            />
            <input
              type="search"
              value={searchText}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
              onChange={event => {
                setSearchText(event.target.value);
                setSearchFocused(true);
              }}
              placeholder="Найти кофейню на карте…"
              aria-label="Найти кофейню на карте"
              className="map-explore-glass h-11 w-full rounded-full pl-10 pr-10 text-sm font-medium focus:border-[#EAB308] focus:outline-none"
            />
            {searchText && (
              <button
                type="button"
                aria-label="Очистить поиск на карте"
                onClick={() => setSearchText('')}
                className="absolute right-0.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full"
                style={{ color: c.textSecondary }}
              >
                <X size={16} aria-hidden />
              </button>
            )}

            {searchFocused && searchText.trim().length >= 2 && (
              <div
                className="map-explore-glass absolute left-0 right-0 top-12 max-h-72 overflow-y-auto rounded-2xl p-1.5"
                role="listbox"
                aria-label="Результаты поиска на карте"
              >
                {searchQuery.isPending ? (
                  <p className="px-3 py-2 text-xs" style={{ color: c.textSecondary }}>Ищем кофейни…</p>
                ) : searchResults.length === 0 ? (
                  <p className="px-3 py-2 text-xs" style={{ color: c.textSecondary }}>Ничего не найдено</p>
                ) : (
                  searchResults.map(shop => (
                    <button
                      key={shop.address.slug}
                      type="button"
                      onMouseDown={event => {
                        event.preventDefault();
                        void selectSearchResult(shop);
                      }}
                      className="flex min-h-11 w-full flex-col items-start rounded-xl px-3 py-2 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <span className="text-sm font-bold">{shop.name}</span>
                      <span className="text-xs" style={{ color: c.textSecondary }}>{shop.addressLine}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        <div className="map-explore-topbar-group flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            aria-pressed={waveFilter === undefined}
            onClick={() => setWaveFilter(undefined)}
            className="map-explore-glass min-h-11 shrink-0 rounded-full px-3.5 text-xs font-bold"
            style={waveFilter === undefined ? { background: brand.primary, borderColor: brand.primary, color: '#1A1412' } : undefined}
          >
            Все волны
          </button>
          {COFFEE_WAVES.map(wave => {
            const active = waveFilter === wave;
            return (
              <button
                key={wave}
                type="button"
                aria-pressed={active}
                onClick={() => setWaveFilter(active ? undefined : wave)}
                className="map-explore-glass min-h-11 shrink-0 rounded-full px-3.5 text-xs font-bold"
                style={active ? { background: brand.primary, borderColor: brand.primary, color: '#1A1412' } : undefined}
              >
                {getCoffeeWaveLabel(wave)}
              </button>
            );
          })}
          {mapLoading && (
            <span className="map-explore-glass inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full" role="status" aria-label="Обновление карты">
              <WobbleRing size={20} />
            </span>
          )}
        </div>
      </div>

      {mapError && (
        <div className="map-explore-glass absolute left-1/2 top-28 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full px-4 py-2 text-xs font-semibold">
          <span>Не удалось загрузить точки карты</span>
          <button
            type="button"
            onClick={() => mapRef.current && void loadViewport(mapRef.current)}
            className="underline"
            style={{ color: brand.primary }}
          >
            Повторить
          </button>
        </div>
      )}

      <div className="map-explore-controls" aria-label="Управление картой">
        <button
          type="button"
          aria-pressed={showZones}
          aria-label={showZones ? 'Скрыть кофейные зоны' : 'Показать кофейные зоны'}
          title="Кофейные зоны"
          onClick={() => setShowZones(value => !value)}
          className="map-explore-glass map-explore-control-btn"
          style={showZones ? { borderColor: brand.primary, color: brand.primary } : undefined}
        >
          <Polygon size={20} aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Приблизить карту"
          onClick={() => mapRef.current?.zoomIn({ duration: reducedMotion ? 0 : 250 })}
          className="map-explore-glass map-explore-control-btn"
        >
          <Plus size={20} aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Отдалить карту"
          onClick={() => mapRef.current?.zoomOut({ duration: reducedMotion ? 0 : 250 })}
          className="map-explore-glass map-explore-control-btn"
        >
          <Minus size={20} aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Моё местоположение"
          onClick={() => void centerOnUser()}
          className="map-explore-glass map-explore-control-btn"
        >
          <Crosshair size={20} aria-hidden />
        </button>
      </div>

      {selectedShopSlug && (
        <aside
          aria-label="Выбранная кофейня"
          className="map-explore-glass map-explore-preview"
        >
          {selectedShopQuery.isPending ? (
            <div className="space-y-3 p-4">
              <div className="flex items-center justify-between">
                <Shimmer width="60%" height={20} />
                <button
                  type="button"
                  aria-label="Закрыть карточку"
                  onClick={() => setSelectedShopSlug(null)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full"
                >
                  <X size={18} aria-hidden />
                </button>
              </div>
              <Shimmer width="85%" height={14} />
              <Shimmer width="100%" height={44} />
            </div>
          ) : selectedShopQuery.isError || !previewShop ? (
            <div className="flex items-center justify-between gap-3 p-4">
              <p className="text-sm font-semibold">Не удалось загрузить кофейню</p>
              <button
                type="button"
                aria-label="Закрыть карточку"
                onClick={() => setSelectedShopSlug(null)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full"
              >
                <X size={18} aria-hidden />
              </button>
            </div>
          ) : (
            <MapShopPreview shop={previewShop} onClose={() => setSelectedShopSlug(null)} />
          )}
        </aside>
      )}
    </main>
  );
}

function MapShopPreview({ shop, onClose }: { shop: DetailedCoffeeShop; onClose: () => void }) {
  const { theme } = useTheme();
  const c = getThemeColors(theme);
  const path = shop.publicAddress?.canonicalPath || shop.canonicalPath || `/coffee-shops/${encodeURIComponent(shop.id)}`;
  const photo = shop.photos?.[0] ? getPhotoUrl(shop.photos[0], 'card') : '';
  const mapLinks = getShopMapLinks(shop);
  const schedule = getShopSchedule(shop);
  const waveLabel = getCoffeeWaveLabel(shop.coffeeWave);
  const hasRating = Number.isFinite(shop.rating) && shop.rating >= 1 && shop.checkInCount > 0;

  return (
    <div>
      <div className="relative flex gap-3 p-4 pb-3">
        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl">
          {photo ? (
            <img src={photo} alt={shop.name} className="h-full w-full object-cover" />
          ) : (
            <ShopPhotoPlaceholder fontSize={10} />
          )}
        </div>
        <div className="min-w-0 flex-1 pr-8">
          <h2 className="truncate text-lg font-extrabold tracking-tight">{shop.name}</h2>
          <p className="mt-0.5 flex items-start gap-1 text-xs leading-snug" style={{ color: c.textSecondary }}>
            <MapPin size={14} weight="fill" color={brand.goldWarm} className="mt-0.5 shrink-0" aria-hidden />
            <span className="line-clamp-2">{shop.location?.address || 'Адрес уточняется'}</span>
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold">
            {hasRating && (
              <span className="inline-flex items-center gap-1">
                <Star size={13} weight="fill" color={brand.primary} aria-hidden />
                {shop.rating.toFixed(1)}
              </span>
            )}
            {waveLabel && <span style={{ color: brand.goldWarm }}>{waveLabel}</span>}
            {schedule.label && <span style={{ color: schedule.isOpen ? '#22C55E' : c.textSecondary }}>{schedule.label}</span>}
          </div>
        </div>
        <button
          type="button"
          aria-label="Закрыть карточку"
          onClick={onClose}
          className="absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EAB308]"
          style={{ color: c.textSecondary }}
        >
          <X size={18} aria-hidden />
        </button>
      </div>

      <div className="flex gap-2 px-4 pb-4">
        <Link
          to={path}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-bold"
          style={{ background: brand.primary, color: '#1A1412' }}
        >
          <span>Открыть</span>
          <ArrowRight size={16} aria-hidden />
        </Link>
        <a
          href={mapLinks.directions}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Построить маршрут до ${shop.name}`}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border px-4 text-sm font-semibold"
          style={{ borderColor: c.border, color: c.textPrimary }}
        >
          <NavigationArrow size={16} weight="fill" color={brand.primary} aria-hidden />
          <span>Маршрут</span>
        </a>
      </div>
    </div>
  );
}
