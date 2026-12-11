import { useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getPhotoUrl, getRoasterBySlug, type RoasterDetails } from '../api/coffeeshop';
import { searchCoffees, type CoffeeCard } from '../api/discovery';
import { ContactLinksCard } from '../components/coffeeshop/ContactButtons';
import { usePublicResolution } from '../components/PublicAddressPage';
import '../components/discovery/Discovery.css';
import Mascot from '../components/Mascot';
import PhotoLightbox from '../components/PhotoLightbox';
import ShopPhotoPlaceholder from '../components/ShopPhotoPlaceholder';
import { RoasterDetailSkeleton, ShopCardSkeleton } from '../components/skeletons';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { brand, dark, light, shadow } from '../design-system';
import { usePageTitle } from '../hooks/usePageTitle';
import { prepareShareUrl, sharePublicContent } from '../lib/attribution';
import { CaretLeft, CaretRight, Coffee, MapPin, ShareNetwork, Storefront } from '../components/Icon';
import './UserProfilePage.css';

type RoasterTab = 'coffee' | 'shops';

function formatCoffeePrice(coffee: CoffeeCard): string | null {
  const offers = (coffee.matchingOffers ?? []).filter(offer => typeof offer.price === 'number' && Number.isFinite(offer.price) && offer.price > 0);
  if (offers.length === 0) {
    return typeof coffee.sortPrice === 'number' && Number.isFinite(coffee.sortPrice) && coffee.sortPrice > 0
      ? `от ${coffee.sortPrice} BYN`
      : null;
  }
  const minOffer = offers.reduce((best, current) => (current.price < best.price ? current : best), offers[0]);
  const weight = minOffer.weightGrams ? ` · ${minOffer.weightGrams} г` : '';
  return `от ${minOffer.price} ${minOffer.currency || 'BYN'}${weight}`;
}

export default function RoasterDetailPage() {
  const { roasterId = '' } = useParams<{ roasterId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const colors = theme === 'dark' ? dark : light;
  const resolution = usePublicResolution();
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const initialTab: RoasterTab = searchParams.get('tab') === 'shops' ? 'shops' : 'coffee';
  const [activeTab, setActiveTab] = useState<RoasterTab>(initialTab);

  const fallbackQuery = useQuery({
    queryKey: ['roaster', 'detail', roasterId],
    queryFn: async ({ signal }) => (await getRoasterBySlug(roasterId, signal)).data,
    enabled: !resolution && Boolean(roasterId),
    staleTime: 60_000,
    retry: false,
  });

  const roaster: RoasterDetails | undefined = resolution
    ? (resolution.data as RoasterDetails)
    : fallbackQuery.data;
  const isLoading = !resolution && fallbackQuery.isPending;
  const isError = !resolution && fallbackQuery.isError;
  const errorStatus = (fallbackQuery.error as { status?: number } | null)?.status;

  const roasterSlug = roaster?.publicAddress?.slug || roaster?.id || roasterId;

  const coffeesQuery = useQuery({
    queryKey: ['roaster', 'coffees', roasterSlug],
    queryFn: ({ signal }) =>
      searchCoffees(
        {
          filters: { roasters: [roasterSlug] },
          sort: 'name_asc',
          page: 1,
          pageSize: 24,
        },
        signal,
      ),
    enabled: Boolean(roaster && roasterSlug),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const title = roaster
    ? `${roaster.name} — обжарщик кофе, кофейни и контакты | CoffeePeek`
    : 'Обжарщик кофе';
  const description = roaster?.about?.trim()
    || (roaster ? `Обжарщик кофе «${roaster.name}»: сорта кофе, кофейни с зерном и контакты на CoffeePeek.` : undefined);
  const canonicalPath = roaster?.publicAddress?.canonicalPath
    ?? roaster?.canonicalPath
    ?? (roasterId ? `/roasters/${encodeURIComponent(roasterId)}` : undefined);

  usePageTitle(title, { description, canonicalPath, noindex: isError });

  const themeVars = {
    '--profile-bg': colors.background,
    '--profile-surface': colors.surface,
    '--profile-border': colors.border,
    '--profile-text': colors.textPrimary,
    '--profile-muted': colors.textSecondary,
    '--profile-gold': brand.primary,
    '--profile-gold-warm': brand.goldWarm,
    '--shop-surface': colors.surface,
    '--shop-border': colors.border,
    '--shop-text': colors.textPrimary,
    '--shop-muted': colors.textSecondary,
    '--shop-accent': brand.goldWarm,
    '--disc-surface': colors.surface,
    '--disc-border': colors.border,
    '--disc-text': colors.textPrimary,
    '--disc-muted': colors.textSecondary,
    '--disc-accent': brand.primary,
    '--disc-inset': theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(28,25,23,0.04)',
    '--disc-shadow': shadow.card,
    '--disc-shadow-hover': shadow.cardHover,
  } as CSSProperties;

  const onBack = () => {
    if (typeof window !== 'undefined' && typeof window.history.state?.idx === 'number' && window.history.state.idx > 0) {
      navigate(-1);
    } else {
      navigate('/roasters', { replace: true });
    }
  };

  if (isLoading) return <RoasterDetailSkeleton />;

  if (isError || !roaster) {
    return (
      <main id="main-content" className="public-profile min-h-screen" style={themeVars}>
        <div className="profile-shell mx-auto flex min-h-[60dvh] w-full flex-col items-center justify-center px-4 pb-10 pt-6 text-center sm:px-8">
          <Mascot pose="astonishment" size={140} />
          <h1 className="mt-4 text-2xl font-extrabold">
            {errorStatus === 404 ? 'Обжарщик не найден' : 'Карточка обжарщика временно недоступна'}
          </h1>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {errorStatus !== 404 && (
              <button type="button" onClick={() => void fallbackQuery.refetch()} className="discovery-pill-btn">
                Повторить
              </button>
            )}
            <Link to="/roasters" className="discovery-pill-btn discovery-pill-btn--active">
              Все обжарщики
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const photos = (roaster.photos ?? [])
    .map(photo => getPhotoUrl(photo, 'detail'))
    .filter(Boolean);
  const shops = roaster.shops ?? [];
  const tags = (roaster.tags ?? []).filter(tag => tag?.name);
  const coffeeItems = coffeesQuery.data?.items ?? [];
  const coffeeCount = Number(
    roaster.availableCoffeeProducts
    ?? roaster.coffeeProductsCount
    ?? coffeesQuery.data?.totalItems
    ?? coffeeItems.length,
  );
  const shopsCount = Number(roaster.coffeeShopsCount ?? shops.length);

  const selectTab = (tab: RoasterTab) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    if (tab === 'shops') next.set('tab', 'shops');
    else next.delete('tab');
    setSearchParams(next, { replace: true });
  };

  const share = async () => {
    try {
      const targetPath = canonicalPath || `/roasters/${encodeURIComponent(roasterId)}`;
      const url = await prepareShareUrl(targetPath, 'roaster_detail');
      const outcome = await sharePublicContent({
        title: roaster.name,
        text: `Обжарщик «${roaster.name}» в CoffeePeek`,
        url,
      }, 'roaster_detail');
      if (outcome === 'copied') showToast('Ссылка на обжарщика скопирована', 'success');
    } catch (error) {
      if ((error as { name?: string })?.name !== 'AbortError') showToast('Не удалось поделиться ссылкой', 'error');
    }
  };

  return (
    <main id="main-content" className="public-profile min-h-screen" style={themeVars}>
      <div className="profile-shell mx-auto w-full px-4 pb-12 pt-3 sm:px-8 sm:pt-6">
        <div className="mb-5 grid grid-cols-[44px_1fr_44px] items-center gap-3">
          <button type="button" className="profile-icon-button" aria-label="Назад" onClick={onBack}>
            <CaretLeft size={23} />
          </button>
          <p className="text-center text-xl font-bold">Обжарщик</p>
          <button
            type="button"
            className="profile-icon-button"
            aria-label="Поделиться обжарщиком"
            onClick={() => void share()}
          >
            <ShareNetwork size={22} />
          </button>
        </div>

        <div className="profile-columns">
          <div className="profile-overview min-w-0 space-y-5">
            <section aria-labelledby="roaster-title">
              <div className="flex items-center gap-3 sm:gap-5">
                {photos.length > 0 ? (
                  <button
                    type="button"
                    className="shrink-0 rounded-full border-0 p-0"
                    aria-label={`Открыть фото обжарщика ${roaster.name}`}
                    onClick={() => setLightboxOpen(true)}
                  >
                    <span
                      className="profile-avatar profile-main-avatar border bg-white p-2"
                      style={{ borderColor: colors.border }}
                    >
                      <img src={photos[0]} alt={roaster.name} className="h-full w-full object-contain" />
                    </span>
                  </button>
                ) : (
                  <span
                    className="profile-avatar profile-main-avatar shrink-0 border"
                    style={{ borderColor: colors.border, background: colors.surface }}
                    aria-hidden
                  >
                    <Storefront size={36} color={colors.textSecondary} />
                  </span>
                )}

                <div className="min-w-0 flex-1">
                  <h1
                    id="roaster-title"
                    className="break-words text-[22px] font-bold leading-tight tracking-tight sm:text-3xl"
                  >
                    {roaster.name}
                  </h1>
                  <dl className="mt-3 grid grid-cols-2 gap-3 sm:gap-4">
                    <div className="min-w-0">
                      <dt className="profile-stat-label">Кофе</dt>
                      <dd className="profile-stat-value">{Number.isFinite(coffeeCount) ? coffeeCount : 0}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="profile-stat-label">Кофейни</dt>
                      <dd className="profile-stat-value">{Number.isFinite(shopsCount) ? shopsCount : 0}</dd>
                    </div>
                  </dl>
                </div>
              </div>

              {roaster.about?.trim() && (
                <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed profile-muted">
                  {roaster.about.trim()}
                </p>
              )}

              {roaster.location?.address && (
                <p className="mt-3 flex items-start gap-2 text-sm leading-snug profile-muted">
                  <MapPin size={17} weight="fill" color={brand.goldWarm} className="mt-0.5 shrink-0" aria-hidden />
                  <span>{roaster.location.address}</span>
                </p>
              )}

              {tags.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-2" aria-label="Особенности обжарщика">
                  {tags.map(tag => (
                    <li
                      key={tag.slug || tag.name}
                      className="profile-panel rounded-full border px-3 py-1 text-xs font-semibold profile-muted"
                    >
                      {tag.name}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <ContactLinksCard
              contact={{
                website: roaster.contact?.siteLink,
                instagram: roaster.contact?.instagramLink,
              }}
              heading="Контакты"
              ariaLabel="Контакты обжарщика"
            />
          </div>

          <section className="min-w-0 space-y-5" aria-label="Ассортимент и кофейни обжарщика">
            <div
              role="tablist"
              aria-label="Разделы обжарщика"
              className="discovery-segmented grid w-full grid-cols-2"
            >
              <button
                type="button"
                role="tab"
                id="roaster-tab-coffee"
                aria-selected={activeTab === 'coffee'}
                aria-controls="roaster-panel-coffee"
                onClick={() => selectTab('coffee')}
                className={`discovery-segmented-tab ${activeTab === 'coffee' ? 'discovery-segmented-tab--active' : ''}`}
              >
                <Coffee size={17} aria-hidden />
                <span>Кофе</span>
              </button>
              <button
                type="button"
                role="tab"
                id="roaster-tab-shops"
                aria-selected={activeTab === 'shops'}
                aria-controls="roaster-panel-shops"
                onClick={() => selectTab('shops')}
                className={`discovery-segmented-tab ${activeTab === 'shops' ? 'discovery-segmented-tab--active' : ''}`}
              >
                <Storefront size={17} aria-hidden />
                <span>Кофейни</span>
              </button>
            </div>

            {activeTab === 'coffee' ? (
              <div id="roaster-panel-coffee" role="tabpanel" aria-labelledby="roaster-tab-coffee" className="space-y-3">
                {coffeesQuery.isPending ? (
                  <div role="status" className="grid gap-4 sm:grid-cols-2">
                    <span className="sr-only">Загрузка кофе обжарщика</span>
                    <ShopCardSkeleton count={4} />
                  </div>
                ) : coffeesQuery.isError ? (
                  <div className="profile-panel rounded-[20px] border px-5 py-8 text-center">
                    <p className="text-sm profile-muted">Не удалось загрузить позиции кофе</p>
                    <button
                      type="button"
                      onClick={() => void coffeesQuery.refetch()}
                      className="discovery-pill-btn mt-4"
                    >
                      Повторить
                    </button>
                  </div>
                ) : coffeeItems.length === 0 ? (
                  <p className="profile-panel rounded-[20px] border px-5 py-8 text-center text-sm profile-muted">
                    Пока нет добавленных позиций кофе
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {coffeeItems.map((coffee, index) => {
                      const photo = coffee.coverPhoto?.urls?.card || coffee.coverPhoto?.fullUrl;
                      const countries = (coffee.countries ?? [])
                        .map(item => item.nameRu || item.nameEn)
                        .filter(Boolean)
                        .join(', ');
                      const details = [
                        countries,
                        ...(coffee.classification?.processing ?? []),
                        ...(coffee.classification?.defaultBrewPurposes ?? []),
                      ].filter(Boolean).slice(0, 3);
                      const priceLabel = formatCoffeePrice(coffee);

                      return (
                        <article
                          key={coffee.address?.slug || `${coffee.name}-${index}`}
                          className="discovery-card"
                        >
                          <div
                            className="discovery-card-media flex aspect-[16/10] w-full items-center justify-center p-4"
                            style={{ background: photo ? '#FFFFFF' : 'var(--disc-inset)' }}
                          >
                            {photo ? (
                              <img src={photo} alt={coffee.name} loading="lazy" className="max-h-full max-w-full object-contain" />
                            ) : (
                              <Coffee size={40} color={colors.textSecondary} aria-hidden />
                            )}
                          </div>
                          <div className="flex flex-1 flex-col gap-2 p-4">
                            <h3 className="break-words text-base font-extrabold leading-snug tracking-tight">
                              {coffee.name}
                            </h3>
                            {details.length > 0 && (
                              <p className="text-xs leading-snug profile-muted">
                                {details.join(' · ')}
                              </p>
                            )}
                            {priceLabel && (
                              <p className="mt-auto pt-1 text-xs font-bold" style={{ color: brand.goldWarm }}>
                                {priceLabel}
                              </p>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div id="roaster-panel-shops" role="tabpanel" aria-labelledby="roaster-tab-shops">
                {shops.length === 0 ? (
                  <p className="profile-panel rounded-[20px] border px-5 py-8 text-center text-sm profile-muted">
                    Пока нет привязанных кофеен
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {shops.map(shop => {
                      const rawShop = shop as { address?: { canonicalPath?: string }; publicAddress?: { canonicalPath?: string }; id: string };
                      const shopPath = rawShop.publicAddress?.canonicalPath || rawShop.address?.canonicalPath || (shop.id ? `/coffee-shops/${encodeURIComponent(shop.id)}` : '');
                      const photo = shop.coverPhoto ? getPhotoUrl(shop.coverPhoto, 'card') : shop.photoUrl;
                      return (
                        <Link key={shop.id || shopPath} to={shopPath} className="discovery-card group">
                          <div className="discovery-card-media aspect-[16/10] w-full">
                            {photo ? (
                              <img src={photo} alt={shop.name} loading="lazy" className="discovery-card-photo object-cover" />
                            ) : (
                              <ShopPhotoPlaceholder />
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 p-4">
                            <h3 className="min-w-0 flex-1 truncate text-base font-extrabold tracking-tight group-hover:underline">
                              {shop.name}
                            </h3>
                            <CaretRight size={16} className="shrink-0 opacity-65" aria-hidden />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {lightboxOpen && photos.length > 0 && (
        <PhotoLightbox images={photos} shopName={roaster.name} onClose={() => setLightboxOpen(false)} />
      )}
    </main>
  );
}
