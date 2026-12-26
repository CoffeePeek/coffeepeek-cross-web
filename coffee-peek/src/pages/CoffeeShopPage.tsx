import { usePublicResolution } from '../components/PublicAddressPage';
import { useEffect, useState, type CSSProperties } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import type { DetailedCoffeeShop } from '../api/coffeeshop';
import { ContactButtons } from '../components/coffeeshop/ContactButtons';
import { PhotoGallery } from '../components/coffeeshop/PhotoGallery';
import { BynSign } from '../components/icons';
import { ShopPublicCheckIns } from '../components/coffeeshop/ShopPublicCheckIns';
import { ShopMenuSection } from '../components/coffeeshop/ShopMenuSection';
import { CafeCoffeeShelfSection } from '../components/coffeeshop/CafeCoffeeShelfSection';
import { ShopCoffeeDetails, ShopDescription, ShopFeatures, ShopHours, ShopPriceInfo } from '../components/coffeeshop/ShopDetailsSections';
import AppInstallButton from '../components/mobile-app/AppInstallButton';
import EmptyState from '../components/EmptyState';
import { ShopDetailSkeleton } from '../components/skeletons';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { usePageTitle } from '../hooks/usePageTitle';
import { useShopData } from '../hooks/useShopData';
import { useEntityDetailAnalytics } from '../hooks/useEntityDetailAnalytics';
import { useFeatureExposure } from '../hooks/useFeatureExposure';
import { useDesktopShopLayout } from '../hooks/useDesktopShopLayout';
import { captureAnalyticsEvent } from '../lib/analytics';
import { prepareShareUrl, sharePublicContent } from '../lib/attribution';
import { distanceKm, formatDistance } from '../utils/distance';
import { getDeviceLocation, getLocationLifetime } from '../utils/geolocation';
import { getPriceRangeTier } from '../utils/priceRange';
import { buildShopMetadata } from '../seo/shopMetadata.mjs';
import { checkInCountLabel, getShopMapLinks } from '../utils/shopDetail';
import { getCoffeeWaveLabel } from '../utils/coffeeWave';
import { getThemeClasses } from '../utils/theme';
import { brand, getThemeColors } from '../design-system';
import { ArrowLeft, CaretRight, Info, MapPin, NavigationArrow, ShareNetwork, Star } from '../components/Icon';
import './CoffeeShopPage.css';

export default function CoffeeShopPage() {
  const { shopId: routeId } = useParams<{ shopId: string }>();
  const resolution = usePublicResolution();
  const shopId = resolution?.id ?? routeId;
  const navigate = useNavigate();
  const { theme } = useTheme();
  const legacyShop = useShopData(resolution ? null : shopId ?? null);
  const { shop, isLoading, error } = resolution
    ? { shop: resolution.data as DetailedCoffeeShop, isLoading: false, error: null }
    : legacyShop;
  const metadata = shop ? buildShopMetadata(shop) : undefined;
  usePageTitle(metadata?.title || 'Кофейня', {
    description: metadata?.description,
    canonicalPath: shop?.publicAddress?.canonicalPath,
    noindex: Boolean(!isLoading && (error || !shop || !shopId)),
  });
  useEntityDetailAnalytics('coffee_shop', !isLoading && !error && shop ? shop.id : undefined);
  if (isLoading) return <ShopDetailSkeleton />;
  if (error || !shop || !shopId) return <main className={`shop-detail-error ${getThemeClasses(theme).text.primary}`}>
    <EmptyState heading="h1" gear="cup" title={error || 'Кофейня не найдена'}>
    {error && <button type="button" className="site-button is-quiet" onClick={() => { void legacyShop.reloadShop(); }}>Повторить загрузку</button>}
    <button type="button" className="site-button" onClick={() => navigate('/')}>На главную</button>
    </EmptyState>
  </main>;
  return <CoffeeShopContent key={shopId} shop={shop} shopSlug={shopId} />;
}

function CoffeeShopContent({ shop, shopSlug }: { shop: DetailedCoffeeShop; shopSlug: string }) {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const desktop = useDesktopShopLayout();
  const [now, setNow] = useState(Date.now);
  const [showPrice, setShowPrice] = useState(false);
  const [hoursExpanded, setHoursExpanded] = useState(false);
  const [featuresExpanded, setFeaturesExpanded] = useState(false);
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const directionsRef = useFeatureExposure<HTMLAnchorElement>('directions', 'shop_detail');
  const roastersRef = useFeatureExposure<HTMLDivElement>('shop_roasters', 'shop_detail', !!shop.roasters?.length);
  const shareRef = useFeatureExposure<HTMLButtonElement>('share', 'shop_detail');
  const c = getThemeColors(theme);
  const classes = getThemeClasses(theme);
  const style = {
    '--shop-bg': c.background, '--shop-surface': c.surface, '--shop-border': c.border,
    '--shop-text': c.textPrimary, '--shop-muted': c.textSecondary, '--shop-accent': brand.goldWarm,
    '--shop-inset': theme === 'dark' ? 'rgba(255,255,255,.045)' : 'rgba(28,25,23,.04)',
  } as CSSProperties;
  const map = getShopMapLinks(shop);
  const latitude = shop.location?.latitude, longitude = shop.location?.longitude;
  const distance = userLocation && map.hasCoordinates && typeof latitude === 'number' && typeof longitude === 'number'
    ? formatDistance(distanceKm(userLocation.latitude, userLocation.longitude, latitude, longitude)) : null;
  const priceTier = getPriceRangeTier(shop.priceRange);
  const hasRating = Number.isFinite(shop.rating) && shop.rating >= 1 && shop.rating <= 5 && shop.checkInCount > 0;
  const checkInsCount = shop.checkInCount ?? 0;
  const coffeeWaveLabel = getCoffeeWaveLabel(shop.coffeeWave);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let cancelled = false;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    void getDeviceLocation().then(position => {
      if (cancelled || !position) return;
      const lifetime = getLocationLifetime(position.timestamp);
      if (!lifetime) return;
      setUserLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      expiry = setTimeout(() => setUserLocation(null), lifetime);
    });
    return () => { cancelled = true; clearTimeout(expiry); };
  }, []);
  const share = async () => {
    captureAnalyticsEvent('shop_action_clicked', { action: 'share', entry_point: 'shop_header' });
    try {
      const path = shop.publicAddress?.canonicalPath ?? shop.canonicalPath ?? `/coffee-shops/${encodeURIComponent(shopSlug)}`;
      const url = await prepareShareUrl(path, 'shop_detail');
      if (await sharePublicContent({ title: shop.name, text: `Кофейня «${shop.name}» в CoffeePeek`, url }, 'shop_detail') === 'copied') showToast('Ссылка скопирована', 'success');
    } catch (error) {
      if ((error as { name?: string })?.name !== 'AbortError') showToast('Не удалось поделиться ссылкой', 'error');
    }
  };
  const back = () => {
    if (typeof window.history.state?.idx === 'number' && window.history.state.idx > 0) navigate(-1);
    else navigate('/');
  };
  const overview = <div className="shop-overview">
          <div className="shop-stats" aria-label="Информация о кофейне">
            <a href="#shop-check-ins" className="shop-stat" aria-label={`${hasRating ? `Рейтинг ${shop.rating.toFixed(1)} из 5` : 'Пока нет оценок'}, ${checkInCountLabel(checkInsCount)}. Перейти к чекинам`}>
              <div><Star size={18} weight="fill" /><strong>{hasRating ? shop.rating.toFixed(1) : '—'}</strong><CaretRight size={14} className="shop-stat-chevron" /></div>
              <span>{checkInCountLabel(checkInsCount)}</span>
            </a>
            {distance && <div className="shop-stat"><div><NavigationArrow size={18} /><strong>{distance}</strong></div><span>От вас</span></div>}
            {priceTier && <button type="button" className="shop-stat" aria-label="Узнать о стоимости капучино" onClick={() => setShowPrice(true)}>
              <div><BynSign size={19} color={brand.goldWarm} /><strong>{priceTier === 1 ? '< 8 BYN' : priceTier === 2 ? '8 BYN' : '> 8 BYN'}</strong><Info size={15} className="shop-stat-chevron" /></div><span>Стоимость</span>
            </button>}
          </div>
          <div className="shop-actions">
            <a ref={directionsRef} href={map.directions} target="_blank" rel="noopener noreferrer" className="shop-route-button" onClick={() => captureAnalyticsEvent('shop_action_clicked', { action: 'directions', entry_point: 'mobile_actions' })}><NavigationArrow size={20} weight="fill" />Маршрут</a>
            <button type="button" className="shop-share-button" onClick={() => void share()}><ShareNetwork size={20} />Поделиться</button>
          </div>
          <section className="shop-app-card" aria-labelledby="shop-app-title">
            <h2 id="shop-app-title">Не потеряй эту кофейню.</h2>
            <p>Добавь её в избранное, отмечай визиты и находи хороший кофе рядом.</p>
            <AppInstallButton placement="shop_detail" className="shop-app-button">Сохранить в приложении</AppInstallButton>
          </section>
          {map.hasCoordinates && typeof latitude === 'number' && typeof longitude === 'number' && (
            <Link
              to={`/map?lat=${latitude}&lon=${longitude}&shop=${encodeURIComponent(shopSlug)}`}
              className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold lowercase underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EAB308]"
              style={{ color: brand.goldWarm }}
            >
              <MapPin size={16} weight="fill" aria-hidden />
              Показать на карте CoffeePeek
            </Link>
          )}
        </div>;
  const hours = <ShopHours shop={shop} now={now} expanded={hoursExpanded} onToggle={() => setHoursExpanded(value => !value)} />;
  const contacts = <ContactButtons shop={shop} textMain={classes.text.primary} textMuted={classes.text.secondary} cardBg={classes.bg.card} borderColor={classes.border.default} />;
  const features = <ShopFeatures shop={shop} expanded={featuresExpanded} onToggle={() => setFeaturesExpanded(value => !value)} />;
  return <div className="shop-detail" style={style}>
    <div className="shop-detail-shell">
      <main className="shop-detail-layout">
        <div className="shop-primary-column">
          <PhotoGallery shop={shop} actions={<>
            <button type="button" className="shop-hero-circle" aria-label="Назад" onClick={back}><ArrowLeft size={22} /></button>
            <button type="button" ref={shareRef} className="shop-hero-circle" aria-label="Поделиться кофейней" onClick={() => void share()}><ShareNetwork size={22} /></button>
          </>}>
            <h1 title={shop.name}>{shop.name}</h1>
            <a className="shop-hero-address" href={map.map} target="_blank" rel="noopener noreferrer" aria-label={`Показать на карте: ${shop.location?.address || shop.name}`}>
              <MapPin size={18} weight="fill" aria-hidden /><span>{shop.location?.address || 'Показать на карте'}</span>
            </a>
            {(shop.isNew || coffeeWaveLabel) && <div className="shop-identity-badges">
              {shop.isNew && <span className="shop-new-badge">Новая кофейня</span>}
              {coffeeWaveLabel && <span className="shop-wave-badge">{coffeeWaveLabel}</span>}
            </div>}
          </PhotoGallery>
          <div className="shop-detail-main">
            {!desktop && overview}
            <div className="shop-detail-sections">
              <ShopDescription description={shop.description} />
              {!!(shop.roasters?.length || shop.beans?.length || shop.equipments?.length) && <div ref={roastersRef}><ShopCoffeeDetails shop={shop} /></div>}
              {!desktop && hours}
              {shop.publicAddress?.slug && <CafeCoffeeShelfSection canonicalSlug={shop.publicAddress.slug} />}
              <ShopMenuSection menu={shop.menu} textMain={classes.text.primary} textMuted={classes.text.secondary} cardBg={classes.bg.card} borderColor={classes.border.default} />
              {!desktop && contacts}
              {!desktop && features}
              <ShopPublicCheckIns key={shopSlug} shopSlug={shopSlug} coffeeShopName={shop.name} averageRating={shop.rating} totalCount={checkInsCount} initialCheckIns={shop.checkIns} />
            </div>
          </div>
        </div>
        {desktop && <aside className="shop-sidebar" aria-label="Информация и контакты кофейни">
          {overview}{hours}{contacts}{features}
        </aside>}
      </main>
    </div>
    {showPrice && priceTier && <ShopPriceInfo tier={priceTier} onClose={() => setShowPrice(false)} />}
  </div>;
}
