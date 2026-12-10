import { useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getPhotoUrl, getRoasterBySlug, type RoasterDetails } from '../api/coffeeshop';
import { usePublicResolution } from '../components/PublicAddressPage';
import '../components/discovery/Discovery.css';
import Mascot from '../components/Mascot';
import PhotoLightbox from '../components/PhotoLightbox';
import ShopPhotoPlaceholder from '../components/ShopPhotoPlaceholder';
import { RoasterDetailSkeleton } from '../components/skeletons';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { brand, getThemeColors, shadow } from '../design-system';
import { usePageTitle } from '../hooks/usePageTitle';
import { prepareShareUrl, sharePublicContent } from '../lib/attribution';
import { instagramHandle, instagramUrl, toWebsiteHref } from '../utils/shopUtils';
import { ArrowLeft, Globe, InstagramLogo, MapPin, ShareNetwork, Storefront } from '../components/Icon';

export default function RoasterDetailPage() {
  const { roasterId = '' } = useParams<{ roasterId: string }>();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const c = getThemeColors(theme);
  const resolution = usePublicResolution();
  const [lightboxOpen, setLightboxOpen] = useState(false);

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

  const title = roaster
    ? `${roaster.name} — обжарщик кофе, кофейни и контакты | CoffeePeek`
    : 'Обжарщик кофе';
  const description = roaster?.about?.trim()
    || (roaster ? `Обжарщик кофе «${roaster.name}»: кофейни, где представлено зерно, и контакты на CoffeePeek.` : undefined);
  const canonicalPath = roaster?.publicAddress?.canonicalPath
    ?? roaster?.canonicalPath
    ?? (roasterId ? `/roasters/${encodeURIComponent(roasterId)}` : undefined);

  usePageTitle(title, { description, canonicalPath, noindex: isError });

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

  if (isLoading) return <RoasterDetailSkeleton />;

  if (isError || !roaster) {
    return (
      <div className="discovery-page" style={themeVars}>
        <main id="main-content" className="discovery-shell flex min-h-[60dvh] flex-col items-center justify-center text-center">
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
        </main>
      </div>
    );
  }

  const photos = (roaster.photos ?? [])
    .map(photo => getPhotoUrl(photo, 'detail'))
    .filter(Boolean);
  const rawWebsite = roaster.contact?.siteLink?.trim();
  const websiteHref = rawWebsite ? toWebsiteHref(rawWebsite) : undefined;
  const safeWebsiteHref = websiteHref && /^https?:\/\//i.test(websiteHref) ? websiteHref : undefined;
  const rawInstagram = roaster.contact?.instagramLink?.trim();
  const igHref = rawInstagram ? instagramUrl(rawInstagram) : undefined;
  const safeIgHref = igHref && /^https?:\/\//i.test(igHref) ? igHref : undefined;
  const shops = roaster.shops ?? [];
  const tags = (roaster.tags ?? []).filter(tag => tag?.name);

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
    <div className="discovery-page" style={themeVars}>
      <main id="main-content" className="discovery-shell space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Навигационная цепочка" className="flex items-center gap-2 text-sm" style={{ color: c.textSecondary }}>
            <button
              type="button"
              onClick={() => navigate('/roasters')}
              className="inline-flex min-h-11 items-center gap-1.5 font-semibold hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EAB308]"
              style={{ color: c.textPrimary }}
            >
              <ArrowLeft size={18} aria-hidden />
              Все обжарщики
            </button>
            <span aria-hidden>/</span>
            <span className="truncate">{roaster.name}</span>
          </nav>

          <button type="button" onClick={() => void share()} aria-label="Поделиться обжарщиком" className="discovery-pill-btn">
            <ShareNetwork size={18} aria-hidden />
            <span>Поделиться</span>
          </button>
        </div>

        <section
          aria-labelledby="roaster-title"
          className="grid gap-6 rounded-[28px] border p-5 sm:p-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-8"
          style={{ background: c.surface, borderColor: c.border, boxShadow: shadow.card }}
        >
          {photos.length > 0 ? (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label={`Открыть фото обжарщика ${roaster.name}`}
              className="aspect-square w-full max-w-[220px] overflow-hidden rounded-[24px] border bg-white p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EAB308]"
              style={{ borderColor: c.border }}
            >
              <img src={photos[0]} alt={roaster.name} className="h-full w-full object-contain" />
            </button>
          ) : (
            <div
              className="flex aspect-square w-full max-w-[220px] items-center justify-center rounded-[24px] border"
              style={{ borderColor: c.border, background: c.surfaceAlt }}
            >
              <Storefront size={56} color={c.textSecondary} aria-hidden />
            </div>
          )}

          <div className="min-w-0 space-y-4">
            <h1 id="roaster-title" className="font-extended text-2xl font-black tracking-tight sm:text-4xl">
              {roaster.name}
            </h1>

            {roaster.location?.address && (
              <p className="flex items-start gap-2 text-sm sm:text-base" style={{ color: c.textSecondary }}>
                <MapPin size={18} weight="fill" color={brand.goldWarm} className="mt-0.5 shrink-0" aria-hidden />
                <span>{roaster.location.address}</span>
              </p>
            )}

            {roaster.about?.trim() && (
              <p className="whitespace-pre-line text-base leading-relaxed" style={{ color: c.textSecondary }}>
                {roaster.about.trim()}
              </p>
            )}

            <div className="flex flex-wrap gap-3 text-sm font-semibold">
              <span className="rounded-full border px-3.5 py-1.5" style={{ borderColor: c.border }}>
                Кофеен с зерном: {roaster.coffeeShopsCount ?? shops.length}
              </span>
              {(roaster.availableCoffeeProducts ?? roaster.coffeeProductsCount) != null && (
                <span className="rounded-full border px-3.5 py-1.5" style={{ borderColor: c.border }}>
                  Позиций кофе: {roaster.availableCoffeeProducts ?? roaster.coffeeProductsCount}
                </span>
              )}
            </div>

            {tags.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="Особенности обжарщика">
                {tags.map(tag => (
                  <li
                    key={tag.slug || tag.name}
                    className="rounded-full border px-3 py-1 text-xs font-semibold"
                    style={{ borderColor: c.border, color: c.textSecondary }}
                  >
                    {tag.name}
                  </li>
                ))}
              </ul>
            )}

            {(safeWebsiteHref || safeIgHref) && (
              <div className="flex flex-wrap gap-3 pt-1">
                {safeWebsiteHref && (
                  <a href={safeWebsiteHref} target="_blank" rel="noopener noreferrer" className="discovery-pill-btn">
                    <Globe size={18} color={brand.primary} aria-hidden />
                    <span>{rawWebsite!.replace(/^https?:\/\//i, '').replace(/\/$/, '')}</span>
                  </a>
                )}
                {safeIgHref && (
                  <a href={safeIgHref} target="_blank" rel="noopener noreferrer" className="discovery-pill-btn">
                    <InstagramLogo size={18} color={brand.primary} aria-hidden />
                    <span>{instagramHandle(rawInstagram!)}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </section>

        <section aria-labelledby="roaster-shops-heading" className="space-y-4">
          <h2 id="roaster-shops-heading" className="text-xl font-extrabold tracking-tight sm:text-2xl">
            Кофейни с этим кофе
          </h2>
          {shops.length === 0 ? (
            <p className="text-sm" style={{ color: c.textSecondary }}>
              Пока нет привязанных кофеен.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                    <div className="p-4">
                      <h3 className="text-lg font-extrabold tracking-tight group-hover:underline">{shop.name}</h3>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {lightboxOpen && photos.length > 0 && (
        <PhotoLightbox images={photos} shopName={roaster.name} onClose={() => setLightboxOpen(false)} />
      )}
    </div>
  );
}
